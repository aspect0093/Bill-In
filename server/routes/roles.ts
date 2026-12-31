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

export function registerRolesRoutes(app: Express) {
app.get("/api/roles", auth, cacheRoute("roles", 300), async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_roles")) return res.status(403).json({ error: MSG.forbidden });
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);
    const cursor = Number(req.query.cursor) || 0;
    const search = String(req.query.search || "").trim().toLowerCase();
    const all = await db.select().from(roles).orderBy(desc(roles.id));
    let filtered = cursor > 0 ? all.filter(r => r.id < cursor) : all;
    if (search) filtered = filtered.filter(r => r.name.toLowerCase().includes(search));
    const page = filtered.slice(0, limit);
    const nextCursor = page.length === limit ? page[page.length - 1].id : null;
    res.json({ items: page.map(publicRole), nextCursor, permissions: PERMISSION_OPTIONS });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.post("/api/roles", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_roles")) return res.status(403).json({ error: MSG.forbidden });
    const { name, color, textColor, permissions } = req.body || {};
    const cleanColor = String(color || "");
    const cleanTextColor = String(textColor || "");
    const { cleanName, error: nameError } = validateRoleName(name);
    if (nameError) return res.status(400).json({ error: nameError });
    if (!cleanColor || !cleanTextColor) return res.status(400).json({ error: MSG.missingRoleFields });
    if (!COLOR_RE.test(cleanColor) || !COLOR_RE.test(cleanTextColor)) return res.status(400).json({ error: MSG.invalidColor });
    if (!Array.isArray(permissions) || permissions.some(p => !PERMISSION_KEYS.includes(p))) {
      return res.status(400).json({ error: MSG.invalidPermissions });
    }
    const allRoles = await db.select().from(roles);
    if (allRoles.some(r => r.name.toLowerCase() === cleanName.toLowerCase())) return res.status(409).json({ error: MSG.duplicateRole });
    const [created] = await db.insert(roles).values({
      name: cleanName,
      color: cleanColor,
      textColor: cleanTextColor,
      permissions: Array.from(new Set(permissions as string[])),
    }).returning();
    res.status(201).json(publicRole(created));
  } catch (e: any) {
    if (e?.code === "23505") return res.status(409).json({ error: MSG.duplicateRole });
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.put("/api/roles/:id", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_roles")) return res.status(403).json({ error: MSG.forbidden });
    const id = Number(req.params.id);
    const allRoles = await db.select().from(roles);
    const target = Number.isInteger(id) ? allRoles.find(r => r.id === id) : null;
    if (!target) return res.status(404).json({ error: MSG.roleNotFound });
    const { name, color, textColor, permissions } = req.body || {};
    const cleanColor = String(color || "");
    const cleanTextColor = String(textColor || "");
    const { cleanName, error: nameError } = validateRoleName(name);
    if (nameError) return res.status(400).json({ error: nameError });
    if (!cleanColor || !cleanTextColor) return res.status(400).json({ error: MSG.missingRoleFields });
    if (!COLOR_RE.test(cleanColor) || !COLOR_RE.test(cleanTextColor)) return res.status(400).json({ error: MSG.invalidColor });
    if (!Array.isArray(permissions) || permissions.some(p => !PERMISSION_KEYS.includes(p))) {
      return res.status(400).json({ error: MSG.invalidPermissions });
    }
    if (allRoles.some(r => r.id !== id && r.name.toLowerCase() === cleanName.toLowerCase())) return res.status(409).json({ error: MSG.duplicateRole });
    const [updated] = await db.update(roles).set({
      name: cleanName,
      color: cleanColor,
      textColor: cleanTextColor,
      permissions: Array.from(new Set(permissions as string[])),
    }).where(eq(roles.id, id)).returning();
    res.json(publicRole(updated));
  } catch (e: any) {
    if (e?.code === "23505") return res.status(409).json({ error: MSG.duplicateRole });
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.delete("/api/roles/:id", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_roles")) return res.status(403).json({ error: MSG.forbidden });
    const id = Number(req.params.id);
    const allRoles = await db.select().from(roles);
    const target = Number.isInteger(id) ? allRoles.find(r => r.id === id) : null;
    if (!target) return res.status(404).json({ error: MSG.roleNotFound });
    if (DEFAULT_ROLE_NAMES.includes(target.name.toLowerCase())) return res.status(403).json({ error: MSG.defaultRoleCannotDelete });
    const allUsers = await db.select().from(users);
    if (allUsers.some(u => u.roleId === id)) return res.status(409).json({ error: MSG.roleInUse });
    await db.delete(roles).where(eq(roles.id, id));
    res.json({ ok: true, id });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});
}
