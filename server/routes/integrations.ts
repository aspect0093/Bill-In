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

export function registerIntegrationsRoutes(app: Express) {
app.get("/api/integrations/smtp", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_integrations")) return res.status(403).json({ error: MSG.forbidden });
    const row = await getSettingsRow();
    res.json(publicSmtp(row));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.put("/api/integrations/smtp", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_integrations")) return res.status(403).json({ error: MSG.forbidden });
    const body = req.body || {};
    const host = String(body.host || "").trim();
    const port = Number(body.port);
    const secure = !!body.secure;
    const username = String(body.username || "").trim();
    const fromEmail = String(body.fromEmail || "").trim();
    const fromName = String(body.fromName || "").trim();
    const passwordInput = String(body.password || "");
    if (!host) return res.status(400).json({ error: "Please enter the SMTP host." });
    if (host.length > 255) return res.status(400).json({ error: "SMTP host must be 255 characters or fewer." });
    if (!Number.isInteger(port) || port < 1 || port > 65535) return res.status(400).json({ error: "Port must be a whole number between 1 and 65535." });
    if (username.length > 255) return res.status(400).json({ error: "Username must be 255 characters or fewer." });
    if (fromEmail.length > 254 || !EMAIL_RE.test(fromEmail)) return res.status(400).json({ error: MSG.invalidEmail });
    if (fromName.length > 100) return res.status(400).json({ error: "From name must be 100 characters or fewer." });
    if (passwordInput.length > 512) return res.status(400).json({ error: "Password must be 512 characters or fewer." });
    const row = await getSettingsRow();
    const existing = row.smtpConfig && typeof row.smtpConfig === "object" ? row.smtpConfig : {};
    const config = {
      host,
      port,
      secure,
      username,
      password: passwordInput || existing.password || "",
      fromEmail,
      fromName,
    };
    const [updated] = await db.update(appSettings).set({ smtpConfig: config }).where(eq(appSettings.id, row.id)).returning();
    res.json(publicSmtp(updated));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.post("/api/integrations/smtp/test", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_integrations")) return res.status(403).json({ error: MSG.forbidden });
    const row = await getSettingsRow();
    const c = row.smtpConfig;
    if (!c || typeof c !== "object" || !c.host) return res.status(400).json({ ok: false, message: "SMTP is not set up yet." });
    const port = Number(c.port) || 587;
    const hasAuth = !!(c.username || c.password);
    const transporter = nodemailer.createTransport({
      host: String(c.host),
      port,
      secure: !!c.secure,
      auth: hasAuth ? { user: String(c.username || ""), pass: String(c.password || "") } : undefined,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
    try {
      await transporter.verify();
    } catch (err: any) {
      const message = String(err?.message || "Could not connect to the SMTP server.");
      return res.json({ ok: false, message });
    } finally {
      transporter.close();
    }
    res.json({ ok: true, message: `Connected to ${c.host}:${port} and login was accepted.` });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, message: MSG.serverError });
  }
});

app.delete("/api/integrations/smtp", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_integrations")) return res.status(403).json({ error: MSG.forbidden });
    const row = await getSettingsRow();
    const [updated] = await db.update(appSettings).set({ smtpConfig: null }).where(eq(appSettings.id, row.id)).returning();
    res.json(publicSmtp(updated));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});
}
