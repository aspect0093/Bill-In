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

export function registerUsersRoutes(app: Express) {
app.get("/api/users", auth, cacheRoute("users", 60), async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_users")) return res.status(403).json({ error: MSG.forbidden });
    const limit = Math.min(Number(req.query.limit) || 10, 50);
    const cursor = Number(req.query.cursor) || 0;
    const search = String(req.query.search || "").trim();
    const r = await db.select().from(roles);
    const roleMap = Object.fromEntries(r.map(x => [x.id, x]));
    const rows = await db.select().from(users).orderBy(desc(users.id));
    let filtered = cursor > 0 ? rows.filter(u => u.id < cursor) : rows;
    if (search) filtered = filtered.filter(u => u.name.toLowerCase().includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase()));
    const page = filtered.slice(0, limit);
    const nextCursor = page.length === limit ? page[page.length - 1].id : null;
    res.json({
      items: page.map(u => {
        const role = roleMap[u.roleId ?? 0];
        const { passwordHash: _hash, ...safe } = u;
        return {
          ...safe,
          role: role?.name || "customer",
          roleColor: role?.color || "#ff4500",
          roleTextColor: role?.textColor || "#ffffff",
        };
      }),
      nextCursor,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

// Create user (requires manage_users permission)
app.post("/api/users", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_users")) return res.status(403).json({ error: MSG.forbidden });
    const { name, email, phone, password, roleName } = req.body || {};
    const validationError = validateUserFields({ name, email, phone, password });
    if (validationError) return res.status(400).json({ error: validationError });
    const emailLower = String(email).trim().toLowerCase();
    const phoneTrimmed = String(phone).trim();
    const existing = await db.select().from(users);
    if (existing.some(u => u.email.toLowerCase() === emailLower)) return res.status(409).json({ error: MSG.duplicateUser });
    if (existing.some(u => u.phone === phoneTrimmed)) return res.status(409).json({ error: MSG.duplicateUser });
    const role = (await db.select().from(roles)).find(r => r.name === (roleName || "staff"));
    if (!role) return res.status(400).json({ error: MSG.invalidRole });
    if (!canAssignRole(actor, role)) return res.status(403).json({ error: MSG.forbidden });
    const hash = await bcrypt.hash(password, 10);
    const [created] = await db.insert(users).values({ name: String(name).trim(), email: emailLower, phone: phoneTrimmed, passwordHash: hash, roleId: role.id }).returning();
    const { passwordHash: _hash, ...safeUser } = created;
    res.status(201).json({ ...safeUser, role: role.name, roleColor: role.color, roleTextColor: role.textColor });
  } catch (e: any) {
    if (e?.code === "23505") return res.status(409).json({ error: MSG.duplicateUser });
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

// Update a user's details, role, or password (requires manage_users; never returns password)
app.put("/api/users/:id", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_users")) return res.status(403).json({ error: MSG.forbidden });
    const id = Number(req.params.id);
    const allUsers = await db.select().from(users);
    const target = Number.isInteger(id) ? allUsers.find(u => u.id === id) : null;
    if (!target) return res.status(404).json({ error: MSG.userNotFound });
    const allRoles = await db.select().from(roles);
    const targetRole = allRoles.find(r => r.id === target.roleId);
    if (!canAssignRole(actor, targetRole)) return res.status(403).json({ error: MSG.forbidden });
    const { name, email, phone, password, roleName } = req.body || {};
    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim();
    const cleanPhone = String(phone || "").trim();
    if (!cleanName || !cleanEmail || !cleanPhone) return res.status(400).json({ error: MSG.missingSignUpFields });
    if (cleanName.length > LIMITS.userName) return res.status(400).json({ error: MSG.userNameTooLong });
    if (cleanEmail.length > LIMITS.userEmail) return res.status(400).json({ error: MSG.userEmailTooLong });
    if (!EMAIL_RE.test(cleanEmail)) return res.status(400).json({ error: MSG.invalidEmail });
    if (!PHONE_RE.test(cleanPhone)) return res.status(400).json({ error: MSG.invalidPhone });
    if (password) {
      const cleanPassword = String(password);
      if (cleanPassword.length > LIMITS.password) return res.status(400).json({ error: MSG.passwordTooLong });
      if (!PASSWORD_RE.test(cleanPassword)) return res.status(400).json({ error: MSG.weakPassword });
    }
    const emailLower = cleanEmail.toLowerCase();
    const phoneTrimmed = cleanPhone;
    if (allUsers.some(u => u.id !== id && (u.email.toLowerCase() === emailLower || u.phone === phoneTrimmed))) return res.status(409).json({ error: MSG.duplicateUser });
    let roleId = target.roleId;
    if (roleName !== undefined) {
      const newRole = allRoles.find(r => r.name === roleName);
      if (!newRole) return res.status(400).json({ error: MSG.invalidRole });
      if (!canAssignRole(actor, newRole)) return res.status(403).json({ error: MSG.forbidden });
      roleId = newRole.id;
    }
    const update: any = { name: cleanName, email: emailLower, phone: phoneTrimmed, roleId };
    if (password) update.passwordHash = await bcrypt.hash(String(password), 10);
    const [updated] = await db.update(users).set(update).where(eq(users.id, id)).returning();
    const finalRole = allRoles.find(r => r.id === updated.roleId);
    const { passwordHash: _hash, ...safeUser } = updated;
    res.json({ ...safeUser, role: finalRole?.name || "customer", roleColor: finalRole?.color || "#ff4500", roleTextColor: finalRole?.textColor || "#ffffff" });
  } catch (e: any) {
    if (e?.code === "23505") return res.status(409).json({ error: MSG.duplicateUser });
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

// Delete a user (requires manage_users permission)
app.delete("/api/users/:id", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_users")) return res.status(403).json({ error: MSG.forbidden });
    const id = Number(req.params.id);
    const allUsers = await db.select().from(users);
    const target = Number.isInteger(id) ? allUsers.find(u => u.id === id) : null;
    if (!target) return res.status(404).json({ error: MSG.userNotFound });
    if (target.id === req.user?.id) return res.status(400).json({ error: "You cannot delete your own account." });
    const allRoles = await db.select().from(roles);
    const targetRole = allRoles.find(r => r.id === target.roleId);
    if (!canAssignRole(actor, targetRole)) return res.status(403).json({ error: MSG.forbidden });
    await db.delete(users).where(eq(users.id, id));
    res.json({ ok: true, id });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

// Public signup: always creates a customer account
app.post("/api/signup", async (req, res) => {
  try {
    const { name, email, phone, password } = req.body || {};
    const validationError = validateUserFields({ name, email, phone, password });
    if (validationError) return res.status(400).json({ error: validationError });
    const emailLower = String(email).trim().toLowerCase();
    const phoneTrimmed = String(phone).trim();
    const existing = await db.select().from(users);
    if (existing.some(u => u.email.toLowerCase() === emailLower || u.phone === phoneTrimmed)) {
      return res.status(400).json({ error: MSG.signupFailed });
    }
    let allRoles = await db.select().from(roles);
    let role = allRoles.find(r => r.name === "customer");
    if (!role) {
      await db.insert(roles).values({ name: "customer", color: "#ffd166", textColor: "#1a1a1a", permissions: [] }).onConflictDoNothing();
      allRoles = await db.select().from(roles);
      role = allRoles.find(r => r.name === "customer");
    }
    if (!role) return res.status(500).json({ error: MSG.serverError });
    const hash = await bcrypt.hash(password, 10);
    const [created] = await db.insert(users).values({ name: String(name).trim(), email: emailLower, phone: phoneTrimmed, passwordHash: hash, roleId: role.id }).returning();
    res.status(201).json({ id: created.id, name: created.name, email: created.email, phone: created.phone, role: "customer" });
  } catch (e: any) {
    if (e?.code === "23505") return res.status(400).json({ error: MSG.signupFailed });
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const { email, identifier, password } = req.body || {};
    const cleanId = String(identifier ?? email ?? "").trim();
    const cleanPassword = String(password || "");
    if (!cleanId || !cleanPassword) return res.status(400).json({ error: MSG.missingSignInFields });
    if (cleanId.length > LIMITS.userEmail || cleanPassword.length > LIMITS.password) {
      return res.status(401).json({ error: MSG.invalidCredentials });
    }
    const idLower = cleanId.toLowerCase();
    const normalizePhone = (value: string) => value.replace(/[\s-]/g, "");
    const phoneKey = normalizePhone(cleanId);
    const allUsers = await db.select().from(users);
    let user = allUsers.find(u => u.email.toLowerCase() === idLower);
    if (!user) {
      user = allUsers.find(u => normalizePhone(u.phone) === phoneKey);
    }
    if (!user && /^\d{6,14}$/.test(phoneKey)) {
      const row = await getSettingsRow();
      const code = String(row.countryCode || "+91");
      const fullKey = normalizePhone(`${code}${phoneKey}`);
      user = allUsers.find(u => normalizePhone(u.phone) === fullKey);
    }
    const ok = !!user?.passwordHash && await bcrypt.compare(cleanPassword, user.passwordHash).catch(() => false);
    if (!user || !ok) return res.status(401).json({ error: MSG.invalidCredentials });
    const token = jwt.sign({ id: user.id, email: user.email, tokenVersion: user.tokenVersion ?? 0 }, JWT_SECRET, { expiresIn: "180d" });
    res.json({ token });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});
}
