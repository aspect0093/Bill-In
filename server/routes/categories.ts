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

export function registerCategoriesRoutes(app: Express) {
app.get("/api/categories", auth, cacheRoute("categories", 300), async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_categories")) return res.status(403).json({ error: MSG.forbidden });
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);
    const cursor = Number(req.query.cursor) || 0;
    const search = String(req.query.search || "").trim().toLowerCase();
    const all = await db.select().from(categories).orderBy(desc(categories.id));
    let filtered = cursor > 0 ? all.filter(c => c.id < cursor) : all;
    if (search) filtered = filtered.filter(c => c.name.toLowerCase().includes(search));
    const page = filtered.slice(0, limit);
    const nextCursor = page.length === limit ? page[page.length - 1].id : null;
    res.json({ items: page, nextCursor });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.post("/api/categories", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_categories")) return res.status(403).json({ error: MSG.forbidden });
    const { name } = req.body || {};
    const cleanName = String(name || "").trim();
    if (!cleanName) return res.status(400).json({ error: MSG.missingCategoryFields });
    if (cleanName.length > LIMITS.categoryName) return res.status(400).json({ error: MSG.categoryNameTooLong });
    const all = await db.select().from(categories);
    if (all.some(c => c.name.toLowerCase() === cleanName.toLowerCase())) return res.status(409).json({ error: MSG.duplicateCategory });
    const [created] = await db.insert(categories).values({ name: cleanName }).returning();
    res.status(201).json(created);
  } catch (e: any) {
    if (e?.code === "23505") return res.status(409).json({ error: MSG.duplicateCategory });
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.put("/api/categories/:id", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_categories")) return res.status(403).json({ error: MSG.forbidden });
    const id = Number(req.params.id);
    const all = await db.select().from(categories);
    const target = Number.isInteger(id) ? all.find(c => c.id === id) : null;
    if (!target) return res.status(404).json({ error: MSG.categoryNotFound });
    const { name } = req.body || {};
    const cleanName = String(name || "").trim();
    if (!cleanName) return res.status(400).json({ error: MSG.missingCategoryFields });
    if (cleanName.length > LIMITS.categoryName) return res.status(400).json({ error: MSG.categoryNameTooLong });
    if (all.some(c => c.id !== id && c.name.toLowerCase() === cleanName.toLowerCase())) return res.status(409).json({ error: MSG.duplicateCategory });
    const [updated] = await db.update(categories).set({ name: cleanName }).where(eq(categories.id, id)).returning();
    res.json(updated);
  } catch (e: any) {
    if (e?.code === "23505") return res.status(409).json({ error: MSG.duplicateCategory });
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.delete("/api/categories/:id", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_categories")) return res.status(403).json({ error: MSG.forbidden });
    const id = Number(req.params.id);
    const all = await db.select().from(categories);
    const target = Number.isInteger(id) ? all.find(c => c.id === id) : null;
    if (!target) return res.status(404).json({ error: MSG.categoryNotFound });
    await db.delete(categories).where(eq(categories.id, id));
    res.json({ ok: true, id });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});
}
