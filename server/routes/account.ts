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

export function registerAccountRoutes(app: Express) {
app.get("/api/me", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!actor) return res.status(401).json({ error: MSG.signInRequired });
    const { user, role } = actor;
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: role?.name || "customer",
      roleColor: role?.color || "#ff4500",
      roleTextColor: role?.textColor || "#ffffff",
      permissions: actor.permissions,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

// Update own account details: email, phone, or password.
app.put("/api/account", auth, async (req: any, res) => {
  try {
    const id = Number(req.user?.id);
    const allUsers = await db.select().from(users);
    const user = allUsers.find(u => u.id === id);
    if (!user) return res.status(401).json({ error: MSG.signInRequired });
    const body = req.body || {};
    const update: any = {};
    if (body.email !== undefined || body.phone !== undefined) {
      return res.status(400).json({ error: "To change your email or phone number, verify the 6-digit code sent to you." });
    }
    if (body.name !== undefined) {
      const cleanName = String(body.name || "").trim();
      if (!cleanName) return res.status(400).json({ error: "Please enter your name." });
      if (cleanName.length > LIMITS.userName) return res.status(400).json({ error: MSG.userNameTooLong });
      if (cleanName !== user.name) update.name = cleanName;
    }
    if (body.password !== undefined) {
      const currentPassword = String(body.currentPassword || "");
      if (!currentPassword) return res.status(400).json({ error: "Please enter your current password." });
      const currentValid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!currentValid) return res.status(400).json({ error: "Current password is incorrect." });
      const cleanPassword = String(body.password || "");
      if (cleanPassword.length > LIMITS.password) return res.status(400).json({ error: MSG.passwordTooLong });
      if (!PASSWORD_RE.test(cleanPassword)) return res.status(400).json({ error: MSG.weakPassword });
      if (await bcrypt.compare(cleanPassword, user.passwordHash)) return res.status(400).json({ error: "New password must be different from your current password." });
      update.passwordHash = await bcrypt.hash(cleanPassword, 10);
    }
    if (Object.keys(update).length === 0) return res.status(400).json({ error: MSG.missingSettingsFields });
    const [updated] = await db.update(users).set(update).where(eq(users.id, id)).returning();
    const { passwordHash: _hash, tokenVersion: _version, ...safe } = updated;
    res.json(safe);
  } catch (e: any) {
    if (e?.code === "23505") return res.status(409).json({ error: MSG.duplicateUser });
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

async function requestAccountOtp(req: any, res: any, type: "email" | "phone") {
  try {
    if (!redisReady) return res.status(503).json({ error: "Verification service is not available. Please try again shortly." });
    const id = Number(req.user?.id);
    const [user] = await db.select().from(users).where(eq(users.id, id));
    if (!user) return res.status(401).json({ error: MSG.signInRequired });
    const body = req.body || {};
    const allUsers = await db.select().from(users);
    let target = "";
    if (type === "email") {
      const cleanEmail = String(body.email || "").trim();
      if (cleanEmail.length > LIMITS.userEmail) return res.status(400).json({ error: MSG.userEmailTooLong });
      if (!EMAIL_RE.test(cleanEmail)) return res.status(400).json({ error: MSG.invalidEmail });
      target = cleanEmail.toLowerCase();
      if (target === user.email.toLowerCase()) return res.status(400).json({ error: "This is already your email address." });
      if (allUsers.some(u => u.id !== id && u.email.toLowerCase() === target)) return res.status(409).json({ error: "This email is already registered." });
    } else {
      const cleanPhone = String(body.phone || "").trim();
      if (cleanPhone.length > 20 || !PHONE_RE.test(cleanPhone)) return res.status(400).json({ error: MSG.invalidPhone });
      target = cleanPhone;
      if (target === user.phone) return res.status(400).json({ error: "This is already your phone number." });
      if (allUsers.some(u => u.id !== id && u.phone === target)) return res.status(409).json({ error: "This phone number is already registered." });
    }
    const row = await getSettingsRow();
    const smtp = row.smtpConfig;
    if (!smtp || typeof smtp !== "object" || !smtp.host) return res.status(400).json({ error: "SMTP is not set up. Ask an admin to set up SMTP first." });
    const cooldownTtl = await redis.ttl(otpCooldownKey(id));
    if (cooldownTtl > 0) {
      return res.status(429).json({ error: `Please wait ${cooldownTtl} seconds before requesting a new code.`, retryAfterSeconds: cooldownTtl });
    }
    const existing = await getRedisOtp(id);
    const sends = Number(existing?.sends || 0);
    if (sends >= OTP_MAX_SENDS) {
      const remaining = existing?.expiresAt ? Math.max(1, Math.ceil((Number(existing.expiresAt) - Date.now()) / 1000)) : OTP_VALID_MINUTES * 60;
      return res.status(429).json({ error: "You reached the limit of 5 codes. Please try again later.", retryAfterSeconds: remaining });
    }
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    const codeHash = await bcrypt.hash(code, 10);
    const tplKey = type === "email" ? "email-change-confirmation" : "phone-change-confirmation";
    const to = user.email;
    const vars: any = {
      customerName: user.name,
      otp: code,
      expiryMinutes: OTP_VALID_MINUTES,
      appName: String(row.appName || "Bill-In"),
    };
    if (type === "email") vars.newEmail = target; else vars.newPhone = target;
    try {
      await sendThemedEmail(row, tplKey, to, vars);
    } catch (err: any) {
      console.error("OTP email failed:", err?.message || err);
      return res.status(502).json({ error: "Could not send the code email. Please check SMTP settings and try again." });
    }
    const expiresAt = Date.now() + OTP_VALID_MINUTES * 60000;
    await saveRedisOtp(id, {
      codeHash,
      type,
      newValue: target,
      expiresAt,
      sentAt: Date.now(),
      attempts: 0,
      sends: sends + 1,
    }, OTP_VALID_MINUTES * 60);
    await redis.set(otpCooldownKey(id), "1", { EX: OTP_COOLDOWN_SECONDS });
    res.json({
      ok: true,
      sentTo: to,
      expiresInSeconds: OTP_VALID_MINUTES * 60,
      resendAfterSeconds: OTP_COOLDOWN_SECONDS,
      message: `We sent a 6-digit code to ${to}.`,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
}

async function verifyAccountOtp(req: any, res: any, type: "email" | "phone") {
  try {
    if (!redisReady) return res.status(503).json({ error: "Verification service is not available. Please try again shortly." });
    const id = Number(req.user?.id);
    const [user] = await db.select().from(users).where(eq(users.id, id));
    if (!user) return res.status(401).json({ error: MSG.signInRequired });
    const body = req.body || {};
    const code = String(body.code || "").trim();
    let target = "";
    if (type === "email") {
      const cleanEmail = String(body.email || "").trim().toLowerCase();
      if (!EMAIL_RE.test(cleanEmail)) return res.status(400).json({ error: MSG.invalidEmail });
      target = cleanEmail;
    } else {
      const cleanPhone = String(body.phone || "").trim();
      if (!PHONE_RE.test(cleanPhone)) return res.status(400).json({ error: MSG.invalidPhone });
      target = cleanPhone;
    }
    const otp = await getRedisOtp(id);
    if (!otp || otp.type !== type || !otp.codeHash || otp.newValue !== target) return res.status(400).json({ error: "Request a new code first." });
    if (Number(otp.expiresAt) < Date.now()) {
      await redis.del(otpRedisKey(id));
      return res.status(400).json({ error: "Code expired. Request a new code." });
    }
    if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: "Enter the 6-digit code." });
    const attempts = Number(otp.attempts || 0);
    if (attempts >= OTP_MAX_ATTEMPTS) {
      await redis.del(otpRedisKey(id));
      return res.status(429).json({ error: "Too many wrong codes. Request a new code." });
    }
    const valid = await bcrypt.compare(code, String(otp.codeHash));
    if (!valid) {
      const nextAttempts = attempts + 1;
      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        await redis.del(otpRedisKey(id));
        return res.status(400).json({ error: "Too many wrong codes. Request a new code." });
      }
      const ttlSeconds = Math.ceil((Number(otp.expiresAt) - Date.now()) / 1000);
      await saveRedisOtp(id, { ...otp, attempts: nextAttempts }, ttlSeconds);
      return res.status(400).json({ error: "Incorrect code. Please try again." });
    }
    const allUsers = await db.select().from(users);
    if (type === "email" && allUsers.some(u => u.id !== id && u.email.toLowerCase() === target)) return res.status(409).json({ error: "This email is already registered." });
    if (type === "phone" && allUsers.some(u => u.id !== id && u.phone === target)) return res.status(409).json({ error: "This phone number is already registered." });
    const update: any = type === "email" ? { email: target } : { phone: target };
    const [updated] = await db.update(users).set(update).where(eq(users.id, id)).returning();
    await deleteRedisOtp(id);
    const { passwordHash: _hash, tokenVersion: _version, otp: _otp, ...safe } = updated;
    res.json(safe);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
}

app.post("/api/account/email/request-otp", auth, (req: any, res) => requestAccountOtp(req, res, "email"));
app.post("/api/account/email/verify-otp", auth, (req: any, res) => verifyAccountOtp(req, res, "email"));
app.post("/api/account/phone/request-otp", auth, (req: any, res) => requestAccountOtp(req, res, "phone"));
app.post("/api/account/phone/verify-otp", auth, (req: any, res) => verifyAccountOtp(req, res, "phone"));

// Sign out of all devices: bump the user's token version so every old token stops working.
app.post("/api/auth/logout-all", auth, async (req: any, res) => {
  try {
    const id = Number(req.user?.id);
    const [user] = await db.select().from(users).where(eq(users.id, id));
    if (!user) return res.status(401).json({ error: MSG.signInRequired });
    await db.update(users).set({ tokenVersion: (user.tokenVersion ?? 0) + 1 }).where(eq(users.id, id));
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});
}
