import type { Express } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import nodemailer from "nodemailer";
import { eq, desc, sql } from "drizzle-orm";
import { db } from "../db";
import { invalidateRateLimitConfig } from "../rateLimit";
import { users, roles, categories, products, appSettings, bills, billItems } from "../db/schema";
import { JWT_SECRET, EMAIL_RE, PHONE_RE, PASSWORD_RE, COLOR_RE, LIMITS, PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_SIZE, UPLOAD_ROOT, PRODUCT_UPLOAD_DIR, PRODUCT_IMAGE_URL_PREFIX, BRAND_UPLOAD_DIR, BRAND_URL_PREFIX, DEFAULT_APP_ICON_URL, DEFAULT_FAVICON_URL, BRAND_IMAGE_MAX_BYTES, PERMISSION_OPTIONS, PERMISSION_KEYS, DEFAULT_ROLE_NAMES, MSG, DEFAULT_THEME, THEME_COLOR_FIELDS, INVOICE_COLOR_FIELDS } from "../constants";
import { auth, validateUserFields, validateRoleName, normalizePermissions, publicTheme, getSettingsRow, publicRole, getActor, hasPermission, canAssignRole, parseProductFields, publicProduct, saveProductImage, removeProductImage, saveBrandImage, removeBrandImage, productImageUpload, handleProductImageUpload, brandImageUpload, handleBrandImageUpload, publicSmtp, EMAIL_TEMPLATE_DEFS, OTP_VALID_MINUTES, OTP_MAX_ATTEMPTS, mergedEmailTemplates, renderEmailText, escapeHtml, buildThemedEmailHtml, sendThemedEmail, OTP_COOLDOWN_SECONDS, OTP_MAX_SENDS, otpRedisKey, otpCooldownKey, getRedisOtp, saveRedisOtp, deleteRedisOtp } from "../core";
import { redis, redisReady, REDIS_PREFIX, CACHE_TTL_DEFAULT, cacheGet, cacheSet, cacheDel, cacheDelPrefix, cacheRoute, registerCacheInvalidation } from "../redis";

export function registerSettingsRoutes(app: Express) {
app.get("/api/settings/email-templates", auth, cacheRoute("email-templates", 300), async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_settings")) return res.status(403).json({ error: MSG.forbidden });
    const row = await getSettingsRow();
    res.json(mergedEmailTemplates(row));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.post("/api/settings/email-templates/:key/preview", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_settings")) return res.status(403).json({ error: MSG.forbidden });
    const key = String(req.params.key || "");
    if (!EMAIL_TEMPLATE_DEFS.some(t => t.key === key)) return res.status(404).json({ error: "Email template not found." });
    const row = await getSettingsRow();
    const tpl = mergedEmailTemplates(row).find(t => t.key === key) || EMAIL_TEMPLATE_DEFS[0];
    const body = req.body || {};
    const subject = typeof body.subject === "string" ? body.subject : tpl.subject;
    const templateBody = typeof body.body === "string" ? body.body : tpl.body;
    const previewRow = {
      ...row,
      emailTemplates: {
        ...(row.emailTemplates && typeof row.emailTemplates === "object" ? row.emailTemplates : {}),
        [key]: { subject, body: templateBody },
      },
    };
    const appName = String(row.appName || "Bill-In");
    const vars: any = {
      appName,
      customerName: "Alex",
      otp: "123456",
      expiryMinutes: OTP_VALID_MINUTES,
      newEmail: "new@example.com",
      newPhone: "+91 9876543210",
    };
    const html = buildThemedEmailHtml(previewRow, key, vars);
    const renderedSubject = renderEmailText(subject, vars);
    res.json({ subject: renderedSubject, html });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.put("/api/settings/email-templates/:key", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_settings")) return res.status(403).json({ error: MSG.forbidden });
    const key = String(req.params.key || "");
    if (!EMAIL_TEMPLATE_DEFS.some(t => t.key === key)) return res.status(404).json({ error: "Email template not found." });
    const body = req.body || {};
    const subject = String(body.subject || "").trim();
    const templateBody = String(body.body || "").trim();
    if (!subject) return res.status(400).json({ error: "Please enter an email subject." });
    if (subject.length > 200) return res.status(400).json({ error: "Email subject must be 200 characters or fewer." });
    if (!templateBody) return res.status(400).json({ error: "Please enter the email body." });
    if (templateBody.length > 5000) return res.status(400).json({ error: "Email body must be 5000 characters or fewer." });
    const row = await getSettingsRow();
    const current = mergedEmailTemplates(row);
    const savedMap: any = {};
    for (const t of current) {
      savedMap[t.key] = { subject: t.subject, body: t.body };
    }
    savedMap[key] = { subject, body: templateBody };
    const [updated] = await db.update(appSettings).set({ emailTemplates: savedMap }).where(eq(appSettings.id, row.id)).returning();
    res.json(mergedEmailTemplates(updated).find(t => t.key === key));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

// App theme: public read so auth screens and the whole app use the saved theme
app.get("/api/settings/theme", cacheRoute("settings:theme", 300), async (_req, res) => {
  try {
    const row = await getSettingsRow();
    res.json(publicTheme(row));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.put("/api/settings/theme", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_settings")) return res.status(403).json({ error: MSG.forbidden });
    const body = req.body || {};
    const update: any = {};
    if (body.themeName !== undefined) {
      const cleanThemeName = String(body.themeName || "Custom").trim() || "Custom";
      if (cleanThemeName.length > 50) return res.status(400).json({ error: MSG.themeNameTooLong });
      update.themeName = cleanThemeName;
    }
    if (body.currency !== undefined) {
      const rawCurrency = String(body.currency || "").trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(rawCurrency)) return res.status(400).json({ error: MSG.invalidCurrency });
      update.currency = rawCurrency;
    }
    if (body.currencySymbol !== undefined) {
      const sym = String(body.currencySymbol || "").trim();
      if (!sym) return res.status(400).json({ error: MSG.invalidCurrencySymbol });
      update.currencySymbol = sym;
    }
    if (body.appName !== undefined) {
      const appName = String(body.appName || "").trim();
      if (!appName) return res.status(400).json({ error: MSG.appNameRequired });
      if (appName.length > 100) return res.status(400).json({ error: MSG.appNameTooLong });
      update.appName = appName;
    }
    if (body.printerWidthMm !== undefined) {
      const widthMm = Number(body.printerWidthMm);
      if (!Number.isInteger(widthMm) || widthMm < 10 || widthMm > 500) return res.status(400).json({ error: MSG.invalidPrinterWidth });
      update.printerWidthMm = widthMm;
    }
    if (body.signupEnabled !== undefined) {
      const currentRow = await getSettingsRow();
      const bt = String(currentRow?.salesMode || "retail").toLowerCase();
      if (bt === "retail") {
        update.signupEnabled = false;
      } else {
        update.signupEnabled = body.signupEnabled === true;
      }
    }
    if (body.autoUpdateEnabled !== undefined) {
      update.autoUpdateEnabled = body.autoUpdateEnabled === true;
    }
    if (body.rateLimitEnabled !== undefined) {
      update.rateLimitEnabled = body.rateLimitEnabled === true;
    }
    if (body.rateLimitWindowSeconds !== undefined) {
      const v = Number(body.rateLimitWindowSeconds);
      if (!Number.isInteger(v) || v < 60) return res.status(400).json({ error: "Rate limit window must be at least 60 seconds." });
      update.rateLimitWindowSeconds = v;
    }
    if (body.rateLimitMax !== undefined) {
      const v = Number(body.rateLimitMax);
      if (!Number.isInteger(v) || v < 1) return res.status(400).json({ error: "Rate limit max must be a positive integer." });
      update.rateLimitMax = v;
    }
    if (body.authRateLimitMax !== undefined) {
      const v = Number(body.authRateLimitMax);
      if (!Number.isInteger(v) || v < 1) return res.status(400).json({ error: "Auth rate limit max must be a positive integer." });
      update.authRateLimitMax = v;
    }
    if (body.authLockoutSeconds !== undefined) {
      const v = Number(body.authLockoutSeconds);
      if (!Number.isInteger(v) || v < 60) return res.status(400).json({ error: "Auth lockout must be at least 60 seconds." });
      update.authLockoutSeconds = v;
    }
    for (const field of THEME_COLOR_FIELDS) {
      if (body[field] !== undefined) {
        const value = String(body[field] || "");
        if (!COLOR_RE.test(value)) return res.status(400).json({ error: MSG.invalidTheme });
        update[field] = value;
      }
    }
    for (const field of INVOICE_COLOR_FIELDS) {
      if (body[field] !== undefined) {
        const value = String(body[field] || "");
        if (!COLOR_RE.test(value)) return res.status(400).json({ error: MSG.invalidTheme });
        update[field] = value;
      }
    }
    if (Object.keys(update).length === 0) return res.status(400).json({ error: MSG.missingSettingsFields });
    const row = await getSettingsRow();
    const [updated] = await db.update(appSettings).set(update).where(eq(appSettings.id, row.id)).returning();
    if (update.rateLimitEnabled !== undefined || update.rateLimitWindowSeconds !== undefined || update.rateLimitMax !== undefined || update.authRateLimitMax !== undefined || update.authLockoutSeconds !== undefined) {
      invalidateRateLimitConfig();
    }
    res.json(publicTheme(updated));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

function brandAssetHandler(kind: "icon" | "favicon") {
  return async (req: any, res: any) => {
    if (!req.file?.buffer) return res.status(400).json({ error: MSG.invalidImage });
    let uploaded: string | null = null;
    let savedToDb = false;
    try {
      uploaded = await saveBrandImage(req.file.buffer, kind);
      if (!uploaded) return res.status(400).json({ error: MSG.invalidImage });
      const row = await getSettingsRow();
      const set: any = kind === "icon" ? { appIconPath: uploaded } : { faviconPath: uploaded };
      const oldPath = kind === "icon" ? row.appIconPath : row.faviconPath;
      const [updated] = await db.update(appSettings).set(set).where(eq(appSettings.id, row.id)).returning();
      savedToDb = true;
      if (oldPath && oldPath !== uploaded) await removeBrandImage(oldPath);
      res.json(publicTheme(updated));
    } catch (e) {
      if (!savedToDb && uploaded) await removeBrandImage(uploaded);
      console.error(e);
      res.status(500).json({ error: MSG.serverError });
    }
  };
}

function brandResetHandler(kind: "icon" | "favicon") {
  return async (req: any, res: any) => {
    try {
      const row = await getSettingsRow();
      const set: any = kind === "icon" ? { appIconPath: null } : { faviconPath: null };
      const oldPath = kind === "icon" ? row.appIconPath : row.faviconPath;
      const [updated] = await db.update(appSettings).set(set).where(eq(appSettings.id, row.id)).returning();
      if (oldPath) await removeBrandImage(oldPath);
      res.json(publicTheme(updated));
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: MSG.serverError });
    }
  };
}

function requireSettingsPermission(req: any, res: any): Promise<boolean> {
  return getActor(req.user?.id).then((actor: any) => {
    if (!hasPermission(actor, "manage_settings")) {
      res.status(403).json({ error: MSG.forbidden });
      return false;
    }
    return true;
  });
}

for (const kind of ["icon", "favicon"] as const) {
  app.post(`/api/settings/brand/${kind}`, auth, handleBrandImageUpload, async (req: any, res) => {
    try {
      if (!(await requireSettingsPermission(req, res))) return;
    } catch (e) {
      console.error(e);
      return res.status(500).json({ error: MSG.serverError });
    }
    return brandAssetHandler(kind)(req, res);
  });
  app.delete(`/api/settings/brand/${kind}`, auth, async (req: any, res) => {
    try {
      if (!(await requireSettingsPermission(req, res))) return;
    } catch (e) {
      console.error(e);
      return res.status(500).json({ error: MSG.serverError });
    }
    return brandResetHandler(kind)(req, res);
  });
}

const BRAND_PUBLIC_DIR = "client/public";

function brandFileHandler(defaultFile: string, kind: "icon" | "favicon") {
  return async (_req: any, res: any) => {
    res.setHeader("Cache-Control", "no-cache, max-age=0, must-revalidate");
    try {
      const row = await getSettingsRow();
      const brandPath = kind === "favicon" ? row.faviconPath : row.appIconPath;
      if (typeof brandPath === "string" && brandPath.startsWith(BRAND_URL_PREFIX)) {
        const rel = brandPath.slice(BRAND_URL_PREFIX.length);
        let file: string;
        if (rel.includes("/")) {
          const dirName = rel.split("/")[0];
          if (!dirName || dirName !== path.basename(dirName) || dirName === "." || dirName === "..") throw new Error("bad brand dir");
          file = path.join(BRAND_UPLOAD_DIR, dirName, defaultFile);
        } else {
          // Legacy single-file upload from older versions.
          if (rel !== path.basename(rel)) throw new Error("bad brand file");
          file = path.join(BRAND_UPLOAD_DIR, rel);
        }
        await fs.promises.access(file);
        return res.type(defaultFile.endsWith(".ico") ? "image/x-icon" : "image/png").sendFile(path.resolve(file));
      }
    } catch {
      // fall back to the default file below
    }
    res.type(defaultFile.endsWith(".ico") ? "image/x-icon" : "image/png").sendFile(path.resolve(BRAND_PUBLIC_DIR, defaultFile));
  };
}

app.get("/favicon.ico", brandFileHandler("favicon.ico", "favicon"));
app.get("/favicon-32x32.png", brandFileHandler("favicon-32x32.png", "favicon"));
app.get("/favicon-16x16.png", brandFileHandler("favicon-16x16.png", "favicon"));
app.get("/apple-touch-icon.png", brandFileHandler("apple-touch-icon.png", "icon"));
app.get("/icon-192.png", brandFileHandler("icon-192.png", "icon"));
app.get("/icon-512.png", brandFileHandler("icon-512.png", "icon"));

app.get("/site.webmanifest", cacheRoute("site:manifest", 300), async (_req, res) => {
  let icon192 = "/icon-192.png";
  let icon512 = "/icon-512.png";
  try {
    const row = await getSettingsRow();
    if (typeof row?.appIconPath === "string" && row.appIconPath.startsWith(BRAND_URL_PREFIX)) {
      const rel = row.appIconPath.slice(BRAND_URL_PREFIX.length);
      const dirName = rel.includes("/") ? rel.split("/")[0] : null;
      if (dirName) {
        icon192 = `${BRAND_URL_PREFIX}${dirName}/icon-192.png`;
        icon512 = `${BRAND_URL_PREFIX}${dirName}/icon-512.png`;
      } else {
        icon512 = row.appIconPath;
      }
    }
  } catch {
    // fall back to the default manifest icons
  }
  res.type("application/manifest+json").json({
    name: "Bill-In",
    short_name: "Bill-In",
    description: "Billing and invoicing app.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#f97316",
    icons: [
      { src: icon192, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: icon512, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: icon512, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  });
});
}
