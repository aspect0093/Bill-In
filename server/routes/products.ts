import type { Express } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import nodemailer from "nodemailer";
import { eq, desc, sql } from "drizzle-orm";
import { db } from "../db";
import { users, roles, categories, products, appSettings, bills, billItems } from "../db/schema";
import { JWT_SECRET, EMAIL_RE, PHONE_RE, PASSWORD_RE, COLOR_RE, LIMITS, PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_SIZE, UPLOAD_ROOT, PRODUCT_UPLOAD_DIR, PRODUCT_IMAGE_URL_PREFIX, BRAND_UPLOAD_DIR, BRAND_URL_PREFIX, DEFAULT_APP_ICON_URL, DEFAULT_FAVICON_URL, BRAND_IMAGE_MAX_BYTES, PERMISSION_OPTIONS, PERMISSION_KEYS, DEFAULT_ROLE_NAMES, MSG, DEFAULT_THEME, THEME_COLOR_FIELDS, INVOICE_COLOR_FIELDS } from "../constants";
import { auth, validateUserFields, validateRoleName, normalizePermissions, publicTheme, getSettingsRow, publicRole, getActor, hasPermission, canAssignRole, parseProductFields, publicProduct, saveProductImage, removeProductImage, saveBrandImage, removeBrandImage, productImageUpload, handleProductImageUpload, brandImageUpload, handleBrandImageUpload, publicSmtp, EMAIL_TEMPLATE_DEFS, OTP_VALID_MINUTES, OTP_MAX_ATTEMPTS, mergedEmailTemplates, renderEmailText, escapeHtml, buildThemedEmailHtml, sendThemedEmail, OTP_COOLDOWN_SECONDS, OTP_MAX_SENDS, otpRedisKey, otpCooldownKey, getRedisOtp, saveRedisOtp, deleteRedisOtp } from "../core";
import { redis, redisReady, REDIS_PREFIX, CACHE_TTL_DEFAULT, cacheGet, cacheSet, cacheDel, cacheDelPrefix, cacheRoute, registerCacheInvalidation } from "../redis";

export function registerProductsRoutes(app: Express) {
const PRODUCT_SORTS = ["newest", "oldest", "price_asc", "price_desc", "name_asc", "name_desc", "stock_asc", "stock_desc"];
const PRODUCT_STOCK_FILTERS = ["in", "low", "out", "unlimited"];
const LOW_STOCK_LIMIT = 5;

type ProductCursor = { id: number; price: number; name: string; stock: number | null };

function productSortCmp(sort: string) {
  return (a: any, b: any) => {
    switch (sort) {
      case "oldest":
        return a.id - b.id;
      case "price_asc":
        return Number(a.price) - Number(b.price) || b.id - a.id;
      case "price_desc":
        return Number(b.price) - Number(a.price) || b.id - a.id;
      case "name_asc":
        return String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase()) || b.id - a.id;
      case "name_desc":
        return String(b.name).toLowerCase().localeCompare(String(a.name).toLowerCase()) || b.id - a.id;
      case "stock_asc":
      case "stock_desc": {
        const sa = a.stock === null || a.stock === undefined ? Infinity : Number(a.stock);
        const sb = b.stock === null || b.stock === undefined ? Infinity : Number(b.stock);
        if (sa === sb) return b.id - a.id;
        return sort === "stock_asc" ? (sa < sb ? -1 : 1) : (sa > sb ? -1 : 1);
      }
      default:
        return b.id - a.id;
    }
  };
}

function encodeProductCursor(p: any): string {
  const payload: ProductCursor = { id: p.id, price: Number(p.price) || 0, name: String(p.name || "").toLowerCase(), stock: p.stock === null || p.stock === undefined ? null : Number(p.stock) };
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodeProductCursor(raw: string): ProductCursor | null {
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (!Number.isFinite(Number(parsed?.id))) return null;
    return { id: Number(parsed.id), price: Number(parsed.price) || 0, name: String(parsed.name || "").toLowerCase(), stock: parsed.stock == null ? null : Number(parsed.stock) };
  } catch {
    return null;
  }
}

app.get("/api/products", auth, cacheRoute(req => "products:" + (req.originalUrl || ""), 60), async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_products")) return res.status(403).json({ error: MSG.forbidden });
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);
    const search = String(req.query.search || "").trim().toLowerCase();
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== "" && Number.isFinite(Number(req.query.minPrice)) ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== "" && Number.isFinite(Number(req.query.maxPrice)) ? Number(req.query.maxPrice) : null;
    const stockFilter = PRODUCT_STOCK_FILTERS.includes(String(req.query.stock || "")) ? String(req.query.stock) : null;
    const sort = PRODUCT_SORTS.includes(String(req.query.sort || "")) ? String(req.query.sort) : "newest";
    const rows = await db.select().from(products).orderBy(desc(products.id));
    const catRows = await db.select().from(categories);
    const catMap = Object.fromEntries(catRows.map(c => [c.id, c.name]));
    let filtered = rows;
    if (categoryId) filtered = filtered.filter(p => p.categoryId === categoryId);
    if (minPrice !== null) filtered = filtered.filter(p => Number(p.price) >= minPrice);
    if (maxPrice !== null) filtered = filtered.filter(p => Number(p.price) <= maxPrice);
    if (stockFilter === "in") filtered = filtered.filter(p => p.stock == null || p.stock > 0);
    else if (stockFilter === "low") filtered = filtered.filter(p => p.stock != null && p.stock > 0 && p.stock <= LOW_STOCK_LIMIT);
    else if (stockFilter === "out") filtered = filtered.filter(p => p.stock != null && p.stock <= 0);
    else if (stockFilter === "unlimited") filtered = filtered.filter(p => p.stock == null);
    if (search) {
      filtered = filtered.filter(p =>
        p.name.toLowerCase().includes(search) ||
        (p.description || "").toLowerCase().includes(search) ||
        String(p.categoryId != null ? (catMap[p.categoryId] ?? "") : "").toLowerCase().includes(search)
      );
    }
    const cmp = productSortCmp(sort);
    filtered = [...filtered].sort(cmp);
    const cursorRaw = String(req.query.cursor || "");
    let start = 0;
    if (cursorRaw && cursorRaw !== "0") {
      const cur = decodeProductCursor(cursorRaw);
      if (!cur) return res.status(400).json({ error: "Invalid cursor." });
      start = filtered.findIndex(p => cmp(p, cur) > 0);
      if (start === -1) return res.json({ items: [], nextCursor: null });
    }
    const page = filtered.slice(start, start + limit);
    const hasMore = start + page.length < filtered.length;
    const nextCursor = hasMore && page.length > 0 ? encodeProductCursor(page[page.length - 1]) : null;
    res.json({ items: page.map(p => publicProduct(p, p.categoryId != null ? (catMap[p.categoryId] ?? null) : null)), nextCursor });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.post("/api/products", auth, handleProductImageUpload, async (req: any, res) => {
  let uploadedImage: string | null = null;
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_products")) return res.status(403).json({ error: MSG.forbidden });
    const fields = parseProductFields(req.body || {});
    if (fields.error) return res.status(400).json({ error: fields.error });
    const catExists = (await db.select().from(categories)).find(c => c.id === fields.categoryId);
    if (!catExists) return res.status(400).json({ error: MSG.productCategoryNotFound });
    if (req.file?.buffer) {
      uploadedImage = await saveProductImage(req.file.buffer);
      if (!uploadedImage) return res.status(400).json({ error: MSG.invalidImage });
    }
    const [created] = await db.insert(products).values({
      name: fields.name!,
      description: fields.description!,
      price: fields.price!,
      imagePath: uploadedImage,
      categoryId: fields.categoryId,
      stock: fields.stock,
    }).returning();
    res.status(201).json(publicProduct(created, catExists.name));
  } catch (e) {
    if (uploadedImage) await removeProductImage(uploadedImage);
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.put("/api/products/:id", auth, handleProductImageUpload, async (req: any, res) => {
  let uploadedImage: string | null = null;
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_products")) return res.status(403).json({ error: MSG.forbidden });
    const id = Number(req.params.id);
    const target = Number.isInteger(id) ? (await db.select().from(products)).find(p => p.id === id) : null;
    if (!target) return res.status(404).json({ error: MSG.productNotFound });
    const fields = parseProductFields(req.body || {});
    if (fields.error) return res.status(400).json({ error: fields.error });
    const catExists = (await db.select().from(categories)).find(c => c.id === fields.categoryId);
    if (!catExists) return res.status(400).json({ error: MSG.productCategoryNotFound });
    if (req.file?.buffer) {
      uploadedImage = await saveProductImage(req.file.buffer);
      if (!uploadedImage) return res.status(400).json({ error: MSG.invalidImage });
    }
    const [updated] = await db.update(products).set({
      name: fields.name!,
      description: fields.description!,
      price: fields.price!,
      imagePath: uploadedImage ?? target.imagePath,
      categoryId: fields.categoryId,
      stock: fields.stock,
    }).where(eq(products.id, id)).returning();
    if (uploadedImage && target.imagePath && target.imagePath !== uploadedImage) {
      await removeProductImage(target.imagePath);
    }
    res.json(publicProduct(updated, catExists.name));
  } catch (e) {
    if (uploadedImage) await removeProductImage(uploadedImage);
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.delete("/api/products/:id", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_products")) return res.status(403).json({ error: MSG.forbidden });
    const id = Number(req.params.id);
    const target = Number.isInteger(id) ? (await db.select().from(products)).find(p => p.id === id) : null;
    if (!target) return res.status(404).json({ error: MSG.productNotFound });
    await db.delete(products).where(eq(products.id, id));
    await removeProductImage(target.imagePath);
    res.json({ ok: true, id });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});
}
