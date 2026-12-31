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

const DASHBOARD_PAGE_LIMIT = 12;
const DASHBOARD_MAX_LIMIT = 1000;
const LOW_STOCK_THRESHOLD = 5;

function parseProductCursor(raw: unknown): { score: number; id: number } | null {
  if (!raw) return null;
  const [scoreText, idText] = String(raw).split(":");
  const score = Number(scoreText);
  const id = Number(idText);
  if (!Number.isFinite(score) || !Number.isInteger(id)) return null;
  return { score, id };
}

async function loadTopProductsPage(cursor: { score: number; id: number } | null, limit: number) {
  const [productRows, itemRows] = await Promise.all([
    db.select().from(products),
    db.select().from(billItems),
  ]);
  const soldMap = new Map<number, number>();
  for (const item of itemRows) {
    if (item.productId == null) continue;
    const qty = Number(item.quantity) || 0;
    if (qty <= 0) continue;
    soldMap.set(item.productId, (soldMap.get(item.productId) || 0) + qty);
  }
  const all = productRows
    .filter(p => (soldMap.get(p.id) || 0) > 0)
    .map(p => ({ ...publicProduct(p), soldQty: soldMap.get(p.id) || 0 }))
    .sort((a, b) => b.soldQty - a.soldQty || a.id - b.id);
  const after = cursor
    ? all.filter(item => item.soldQty < cursor.score || (item.soldQty === cursor.score && item.id > cursor.id))
    : all;
  const page = after.slice(0, limit);
  const last = page[page.length - 1];
  return {
    items: page,
    nextCursor: after.length > limit && last ? `${last.soldQty}:${last.id}` : null,
  };
}

async function loadLowStockPage(cursor: { score: number; id: number } | null, limit: number) {
  const productRows = await db.select().from(products);
  const all = productRows
    .filter(p => p.stock != null && Number(p.stock) <= LOW_STOCK_THRESHOLD)
    .map(p => {
      const stock = Number(p.stock);
      return { ...publicProduct(p), stock, stockStatus: stock <= 0 ? "out" : "low" };
    })
    .sort((a, b) => a.stock - b.stock || a.id - b.id);
  const after = cursor
    ? all.filter(item => item.stock > cursor.score || (item.stock === cursor.score && item.id > cursor.id))
    : all;
  const page = after.slice(0, limit);
  const last = page[page.length - 1];
  return {
    items: page,
    nextCursor: after.length > limit && last ? `${last.stock}:${last.id}` : null,
  };
}

export function registerDashboardRoutes(app: Express) {
app.get("/api/dashboard", auth, cacheRoute("dashboard", 30), async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_dashboard")) return res.status(403).json({ error: MSG.forbidden });
    const [billRows, productRows, itemRows] = await Promise.all([
      db.select().from(bills),
      db.select().from(products),
      db.select().from(billItems),
    ]);
    const revenue = billRows.reduce((sum, b) => sum + (Number(b.total) || 0), 0);

    const soldMap = new Map<number, number>();
    for (const item of itemRows) {
      if (item.productId == null) continue;
      const qty = Number(item.quantity) || 0;
      if (qty <= 0) continue;
      soldMap.set(item.productId, (soldMap.get(item.productId) || 0) + qty);
    }
    const productById = new Map(productRows.map(p => [p.id, p]));
    const lowStockThreshold = 5;
    const topProducts = [...soldMap.entries()]
      .map(([id, soldQty]) => {
        const product = productById.get(id);
        if (!product) return null;
        return { ...publicProduct(product), soldQty };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.soldQty - a.soldQty || a.id - b.id);
    const lowStock = productRows
      .filter(p => p.stock != null && Number(p.stock) <= lowStockThreshold)
      .map(p => {
        const stock = Number(p.stock);
        return { ...publicProduct(p), stock, stockStatus: stock <= 0 ? "out" : "low" };
      })
      .sort((a, b) => a.stock - b.stock || a.id - b.id);

    res.json({
      totalInvoices: billRows.length,
      revenue: revenue.toFixed(2),
      products: productRows.length,
      topProducts,
      lowStock,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.get("/api/dashboard/top-products", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_dashboard")) return res.status(403).json({ error: MSG.forbidden });
    const limit = Math.min(Math.max(Number(req.query.limit) || DASHBOARD_PAGE_LIMIT, 1), DASHBOARD_MAX_LIMIT);
    const cursor = parseProductCursor(req.query.cursor);
    res.json(await loadTopProductsPage(cursor, limit));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.get("/api/dashboard/low-stock", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_dashboard")) return res.status(403).json({ error: MSG.forbidden });
    const limit = Math.min(Math.max(Number(req.query.limit) || DASHBOARD_PAGE_LIMIT, 1), DASHBOARD_MAX_LIMIT);
    const cursor = parseProductCursor(req.query.cursor);
    res.json(await loadLowStockPage(cursor, limit));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});
}
