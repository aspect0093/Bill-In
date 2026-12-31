import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import nodemailer from "nodemailer";
import { eq, desc, sql } from "drizzle-orm";
import { db } from "./db";
import { users, roles, categories, products, appSettings, bills, billItems } from "./db/schema";
import { JWT_SECRET, EMAIL_RE, PHONE_RE, PASSWORD_RE, COLOR_RE, LIMITS, PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_SIZE, UPLOAD_ROOT, PRODUCT_UPLOAD_DIR, PRODUCT_IMAGE_URL_PREFIX, BRAND_UPLOAD_DIR, BRAND_URL_PREFIX, DEFAULT_APP_ICON_URL, DEFAULT_FAVICON_URL, BRAND_IMAGE_MAX_BYTES, PERMISSION_OPTIONS, PERMISSION_KEYS, DEFAULT_ROLE_NAMES, MSG, DEFAULT_THEME, THEME_COLOR_FIELDS, INVOICE_COLOR_FIELDS } from "./constants";
import { redis, redisReady, REDIS_PREFIX } from "./redis";

export async function auth(req: any, res: any, next: any) {
  const header = String(req.headers.authorization || "");
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: MSG.signInRequired });
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { id: number; email: string; tokenVersion?: number };
    const [user] = await db.select().from(users).where(eq(users.id, payload.id));
    if (!user || (user.tokenVersion ?? 0) !== (payload.tokenVersion ?? 0)) {
      return res.status(401).json({ error: MSG.sessionExpired });
    }
    req.user = payload;
    return next();
  } catch {
    return res.status(401).json({ error: MSG.sessionExpired });
  }
}

export function validateUserFields({ name, email, phone, password }: any) {
  const cleanName = String(name || "").trim();
  const cleanEmail = String(email || "").trim();
  const cleanPhone = String(phone || "").trim();
  const cleanPassword = String(password || "");
  if (!cleanName || !cleanEmail || !cleanPhone || !cleanPassword) return MSG.missingSignUpFields;
  if (cleanName.length > LIMITS.userName) return MSG.userNameTooLong;
  if (cleanEmail.length > LIMITS.userEmail) return MSG.userEmailTooLong;
  if (!EMAIL_RE.test(cleanEmail)) return MSG.invalidEmail;
  if (!PHONE_RE.test(cleanPhone)) return MSG.invalidPhone;
  if (cleanPassword.length > LIMITS.password) return MSG.passwordTooLong;
  if (!PASSWORD_RE.test(cleanPassword)) return MSG.weakPassword;
  return null;
}

export function validateRoleName(name: any) {
  const cleanName = String(name || "").trim();
  if (!cleanName) return { cleanName, error: MSG.missingRoleFields };
  if (cleanName.length > LIMITS.roleName) return { cleanName, error: MSG.roleNameTooLong };
  return { cleanName, error: null };
}

export function normalizePermissions(value: any): string[] {
  return Array.isArray(value) ? value.filter((p): p is string => typeof p === "string") : [];
}

export function publicTheme(row: any) {
  const bt = String(row?.salesMode || "retail").toLowerCase();
  const signupLocked = bt === "retail";
  const theme: any = { themeName: row?.themeName || DEFAULT_THEME.themeName, appName: row?.appName || DEFAULT_THEME.appName, salesMode: bt, signupEnabled: signupLocked ? false : !!row?.signupEnabled, autoUpdateEnabled: !!row?.autoUpdateEnabled, currency: row?.currency || "USD", currencySymbol: row?.currencySymbol || "$", countryCode: row?.countryCode || "+91", invoiceHeaderColor: DEFAULT_THEME.invoiceHeaderColor, invoiceAccentColor: DEFAULT_THEME.invoiceAccentColor, invoiceTextColor: DEFAULT_THEME.invoiceTextColor };
  const appIconPath = typeof row?.appIconPath === "string" && row.appIconPath.startsWith(BRAND_URL_PREFIX) ? row.appIconPath : null;
  const faviconPath = typeof row?.faviconPath === "string" && row.faviconPath.startsWith(BRAND_URL_PREFIX) ? row.faviconPath : null;
  theme.appIconUrl = appIconPath || DEFAULT_APP_ICON_URL;
  theme.faviconUrl = faviconPath || DEFAULT_FAVICON_URL;
  theme.appIconCustom = !!appIconPath;
  theme.faviconCustom = !!faviconPath;
  const widthMm = Number(row?.printerWidthMm);
  theme.printerWidthMm = Number.isInteger(widthMm) && widthMm >= 10 && widthMm <= 500 ? widthMm : 58;
  for (const field of THEME_COLOR_FIELDS) {
    const value = row?.[field];
    theme[field] = typeof value === "string" && COLOR_RE.test(value) ? value : DEFAULT_THEME[field];
  }
  for (const field of INVOICE_COLOR_FIELDS) {
    const value = row?.[field];
    theme[field] = typeof value === "string" && COLOR_RE.test(value) ? value : DEFAULT_THEME[field];
  }
  return theme;
}

export async function getSettingsRow() {
  const rows = await db.select().from(appSettings).orderBy(appSettings.id);
  if (rows.length > 0) return rows[0];
  const [created] = await db.insert(appSettings).values({}).returning();
  return created;
}

export function publicRole(role: any) {
  return {
    id: role.id,
    name: role.name,
    color: role.color || "#ff4500",
    textColor: role.textColor || "#ffffff",
    permissions: normalizePermissions(role.permissions),
    createdAt: role.createdAt,
  };
}

export async function getActor(userId: any) {
  const user = (await db.select().from(users)).find(u => u.id === Number(userId));
  if (!user) return null;
  const role = user.roleId ? (await db.select().from(roles)).find(r => r.id === user.roleId) : null;
  const permissions = normalizePermissions(role?.permissions);
  return { user, roleName: role?.name || "customer", role, permissions };
}

export function hasPermission(actor: any, permission: string) {
  return !!actor && actor.permissions.includes(permission);
}

export function canAssignRole(actor: any, role: any) {
  const rolePermissions = normalizePermissions(role?.permissions);
  return rolePermissions.every(p => actor.permissions.includes(p));
}

export function parseProductFields(body: any) {
  const name = String(body?.name || "").trim();
  const description = String(body?.description || "").trim();
  const rawPrice = String(body?.price ?? "").trim();
  const categoryIdRaw = body?.categoryId ?? body?.category_id;
  const categoryId = Number(categoryIdRaw);
  const rawStock = String(body?.stock ?? "").trim();
  const stock = rawStock === "" ? null : Number(rawStock);
  if (!name || !rawPrice) return { error: MSG.missingProductFields };
  if (!Number.isInteger(categoryId) || categoryId <= 0) return { error: MSG.productCategoryRequired };
  if (stock !== null && (!Number.isInteger(stock) || stock < 0)) return { error: MSG.invalidStock };
  if (name.length > LIMITS.productName) return { error: MSG.productNameTooLong };
  if (description.length > LIMITS.productDescription) return { error: MSG.productDescriptionTooLong };
  if (!/^\d+(\.\d{1,2})?$/.test(rawPrice)) return { error: MSG.invalidPrice };
  const price = Number(rawPrice);
  if (!Number.isFinite(price) || price < 0 || price > 99999999.99) return { error: MSG.invalidPrice };
  return { name, description, price: price.toFixed(2), categoryId, stock, error: null as string | null };
}

export function publicProduct(product: any, categoryName?: string | null) {
  return {
    id: product.id,
    name: product.name,
    description: product.description || "",
    price: product.price,
    imageUrl: product.imagePath || null,
    categoryId: product.categoryId ?? null,
    stock: product.stock ?? null,
    categoryName: categoryName ?? null,
    createdAt: product.createdAt,
  };
}

export async function saveProductImage(buffer: Buffer): Promise<string | null> {
  try {
    await fs.promises.mkdir(PRODUCT_UPLOAD_DIR, { recursive: true });
    // Auto-orient, center-crop to a 1:1 square, resize, and always output WebP.
    const output = await sharp(buffer, { failOn: "error", limitInputPixels: 100_000_000 })
      .rotate()
      .resize(PRODUCT_IMAGE_SIZE, PRODUCT_IMAGE_SIZE, { fit: "cover", position: "center" })
      .webp({ quality: 82 })
      .toBuffer();
    const filename = `product-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.webp`;
    await fs.promises.writeFile(path.join(PRODUCT_UPLOAD_DIR, filename), output);
    return `${PRODUCT_IMAGE_URL_PREFIX}${filename}`;
  } catch {
    return null;
  }
}

export async function removeProductImage(imagePath?: string | null) {
  if (!imagePath || !imagePath.startsWith(PRODUCT_IMAGE_URL_PREFIX)) return;
  const filename = imagePath.slice(PRODUCT_IMAGE_URL_PREFIX.length);
  if (!filename || filename !== path.basename(filename)) return;
  try {
    await fs.promises.unlink(path.join(PRODUCT_UPLOAD_DIR, filename));
  } catch {
    // Missing/unreadable files are fine to ignore during cleanup.
  }
}

const BRAND_SIZES = {
  favicon: [16, 32, 48, 64],
  icon: [180, 192, 512],
} as const;

const BRAND_SIZE_FILES: Record<"icon" | "favicon", Record<number, string>> = {
  favicon: { 16: "favicon-16x16.png", 32: "favicon-32x32.png", 48: "favicon-48x48.png", 64: "favicon-64x64.png" },
  icon: { 180: "apple-touch-icon.png", 192: "icon-192.png", 512: "icon-512.png" },
};

// Build a multi-size .ico file from PNG images (ICO supports embedded PNG data).
function buildIco(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = Buffer.alloc(16 * images.length);
  let offset = 6 + 16 * images.length;
  images.forEach((img, i) => {
    const e = 16 * i;
    entries.writeUInt8(img.size >= 256 ? 0 : img.size, e);
    entries.writeUInt8(img.size >= 256 ? 0 : img.size, e + 1);
    entries.writeUInt8(0, e + 2);
    entries.writeUInt8(0, e + 3);
    entries.writeUInt16LE(1, e + 4);
    entries.writeUInt16LE(32, e + 6);
    entries.writeUInt32LE(img.data.length, e + 8);
    entries.writeUInt32LE(offset, e + 12);
    offset += img.data.length;
  });
  return Buffer.concat([header, entries, ...images.map(img => img.data)]);
}

// Process one uploaded image into a set of size files in its own folder.
// Returns the URL of the main file (favicon-32x32.png or icon-192.png).
export async function saveBrandImage(buffer: Buffer, kind: "icon" | "favicon"): Promise<string | null> {
  const dirName = `${kind}-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
  const dir = path.join(BRAND_UPLOAD_DIR, dirName);
  let created = false;
  try {
    await fs.promises.mkdir(dir, { recursive: true });
    created = true;
    const source = sharp(buffer, { failOn: "error", limitInputPixels: 100_000_000 }).rotate();
    const buffers = new Map<number, Buffer>();
    for (const size of BRAND_SIZES[kind]) {
      const output = await source
        .clone()
        .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
      buffers.set(size, output);
      await fs.promises.writeFile(path.join(dir, BRAND_SIZE_FILES[kind][size]), output);
    }
    if (kind === "favicon") {
      const ico = buildIco([16, 32, 48].map(size => ({ size, data: buffers.get(size)! })));
      await fs.promises.writeFile(path.join(dir, "favicon.ico"), ico);
      return `${BRAND_URL_PREFIX}${dirName}/favicon-32x32.png`;
    }
    return `${BRAND_URL_PREFIX}${dirName}/icon-192.png`;
  } catch {
    if (created) await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
    return null;
  }
}

// Delete an uploaded brand image folder (or a legacy single file).
export async function removeBrandImage(imagePath?: string | null) {
  if (!imagePath || !imagePath.startsWith(BRAND_URL_PREFIX)) return;
  const rel = imagePath.slice(BRAND_URL_PREFIX.length);
  const first = rel.split("/")[0];
  if (!first || first !== path.basename(first) || first === "." || first === "..") return;
  try {
    const target = path.join(BRAND_UPLOAD_DIR, first);
    const stat = await fs.promises.stat(target);
    if (stat.isDirectory()) await fs.promises.rm(target, { recursive: true, force: true });
    else await fs.promises.unlink(target);
  } catch {
    // Missing/unreadable files are fine to ignore during cleanup.
  }
}

export const productImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: PRODUCT_IMAGE_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || !file.mimetype.startsWith("image/")) {
      cb(new Error("INVALID_IMAGE_TYPE"));
      return;
    }
    cb(null, true);
  },
}).single("image");

export function handleProductImageUpload(req: any, res: any, next: any) {
  productImageUpload(req, res, (err: any) => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE") return res.status(400).json({ error: MSG.imageTooLarge });
    return res.status(400).json({ error: MSG.invalidImage });
  });
}

export const brandImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: BRAND_IMAGE_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || !file.mimetype.startsWith("image/")) {
      cb(new Error("INVALID_IMAGE_TYPE"));
      return;
    }
    cb(null, true);
  },
}).single("image");

export function handleBrandImageUpload(req: any, res: any, next: any) {
  brandImageUpload(req, res, (err: any) => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE") return res.status(400).json({ error: MSG.brandImageTooLarge });
    return res.status(400).json({ error: MSG.invalidImage });
  });
}

export function publicSmtp(row: any) {
  const c = row?.smtpConfig;
  if (!c || typeof c !== "object") return { configured: false };
  return {
    configured: true,
    host: String(c.host || ""),
    port: Number(c.port) || 587,
    secure: !!c.secure,
    username: String(c.username || ""),
    fromEmail: String(c.fromEmail || ""),
    fromName: String(c.fromName || ""),
    hasPassword: !!c.password,
  };
}

export const EMAIL_TEMPLATE_DEFS = [
  {
    key: "email-change-confirmation",
    name: "Email Change Confirmation",
    description: "Code sent to confirm a new email address.",
    variables: ["otp", "expiryMinutes", "newEmail", "customerName", "appName"],
    subject: "Confirm your new email for {{appName}}",
    body: "Hello {{customerName}},\n\nUse this 6-digit code to confirm your new email address ({{newEmail}}):\n\n{{otp}}\n\nThis code is valid for {{expiryMinutes}} minutes. If you did not request this change, ignore this email.",
  },
  {
    key: "phone-change-confirmation",
    name: "Phone Number Change Confirmation",
    description: "Code sent to confirm a new phone number.",
    variables: ["otp", "expiryMinutes", "newPhone", "customerName", "appName"],
    subject: "Confirm your new phone number for {{appName}}",
    body: "Hello {{customerName}},\n\nUse this 6-digit code to confirm your new phone number ({{newPhone}}):\n\n{{otp}}\n\nThis code is valid for {{expiryMinutes}} minutes. If you did not request this change, ignore this email.",
  },
  {
    key: "password-changed",
    name: "Password Changed",
    description: "Notice sent after a password change.",
    variables: ["customerName", "appName"],
    subject: "Your {{appName}} password was changed",
    body: "Hello {{customerName}},\n\nYour password for {{appName}} was changed. If you did not do this, contact an admin right away.",
  },
];

export const OTP_VALID_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;

export function mergedEmailTemplates(row: any) {
  const saved = row?.emailTemplates && typeof row.emailTemplates === "object" ? row.emailTemplates : {};
  return EMAIL_TEMPLATE_DEFS.map(def => {
    const s = saved[def.key];
    return {
      ...def,
      subject: typeof s?.subject === "string" && s.subject ? s.subject : def.subject,
      body: typeof s?.body === "string" && s.body ? s.body : def.body,
    };
  });
}

export function renderEmailText(text: string, vars: Record<string, any>) {
  return String(text).replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
}

export function escapeHtml(value: any) {
  return String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as any)[ch]);
}

export function buildThemedEmailHtml(row: any, tplKey: string, vars: Record<string, any>) {
  const tpl = mergedEmailTemplates(row).find(t => t.key === tplKey) || EMAIL_TEMPLATE_DEFS[0];
  const appName = String(row?.appName || "Bill-In");
  const background = row?.backgroundColor || "#1a1a1a";
  const card = row?.cardColor || "#242424";
  const text = row?.foregroundColor || "#f5f5f5";
  const muted = row?.mutedForegroundColor || "#a3a3a3";
  const primary = row?.primaryColor || "#ff4500";
  const primaryFg = row?.primaryForegroundColor || "#ffffff";
  const border = row?.borderColor || "#333333";
  let last = 0;
  const re = /\{\{\s*(\w+)\s*\}\}/g;
  // Build HTML from the raw template so OTP gets a highlighted chip.
  let rawHtml = "";
  const raw = tpl.body;
  let m: RegExpExecArray | null;
  re.lastIndex = 0;
  while ((m = re.exec(raw))) {
    rawHtml += escapeHtml(raw.slice(last, m.index)).replace(/\n/g, "<br>");
    const k = m[1];
    const value = vars[k];
    if (value === undefined) {
      rawHtml += escapeHtml(m[0]);
    } else if (k === "otp") {
      rawHtml += `<span style="display:inline-block;padding:10px 18px;border-radius:8px;background:${primary};color:${primaryFg};font-size:24px;font-weight:bold;letter-spacing:4px">${escapeHtml(value)}</span>`;
    } else {
      rawHtml += escapeHtml(value);
    }
    last = m.index + m[0].length;
  }
  rawHtml += escapeHtml(raw.slice(last)).replace(/\n/g, "<br>");
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:${background};font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${background};padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${card};border:1px solid ${border};border-radius:12px;overflow:hidden;">
            <tr>
              <td style="background:${primary};color:${primaryFg};padding:20px 24px;font-size:20px;font-weight:bold;">${escapeHtml(appName)}</td>
            </tr>
            <tr>
              <td style="padding:24px;color:${text};font-size:15px;line-height:1.6;">${rawHtml}</td>
            </tr>
            <tr>
              <td style="padding:16px 24px;border-top:1px solid ${border};color:${muted};font-size:12px;">This email was sent by ${escapeHtml(appName)}.</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendThemedEmail(row: any, tplKey: string, to: string, vars: Record<string, any>) {
  const smtp = row?.smtpConfig;
  if (!smtp || typeof smtp !== "object" || !smtp.host) throw new Error("SMTP is not set up yet.");
  const tpl = mergedEmailTemplates(row).find(t => t.key === tplKey) || EMAIL_TEMPLATE_DEFS[0];
  const fullVars = { appName: String(row?.appName || "Bill-In"), ...vars };
  const subject = renderEmailText(tpl.subject, fullVars);
  const text = renderEmailText(tpl.body, fullVars);
  const html = buildThemedEmailHtml(row, tplKey, fullVars);
  const fromEmail = String(smtp.fromEmail || smtp.username || "");
  const fromName = String(smtp.fromName || row?.appName || "Bill-In");
  const hasAuth = !!(smtp.username || smtp.password);
  const transporter = nodemailer.createTransport({
    host: String(smtp.host),
    port: Number(smtp.port) || 587,
    secure: !!smtp.secure,
    auth: hasAuth ? { user: String(smtp.username || ""), pass: String(smtp.password || "") } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  try {
    await transporter.sendMail({ from: fromName ? `"${fromName}" <${fromEmail}>` : fromEmail, to, subject, text, html });
  } finally {
    transporter.close();
  }
}

export const OTP_COOLDOWN_SECONDS = 60;
export const OTP_MAX_SENDS = 5;
export const otpRedisKey = (id: number) => `${REDIS_PREFIX}otp:${id}`;
export const otpCooldownKey = (id: number) => `${REDIS_PREFIX}otp-cooldown:${id}`;

export async function getRedisOtp(id: number) {
  const raw = await redis.get(otpRedisKey(id));
  return raw ? JSON.parse(raw) : null;
}

export async function saveRedisOtp(id: number, data: any, ttlSeconds: number) {
  await redis.set(otpRedisKey(id), JSON.stringify(data), { EX: Math.max(1, Math.ceil(ttlSeconds)) });
}

export async function deleteRedisOtp(id: number) {
  await redis.del([otpRedisKey(id), otpCooldownKey(id)]);
}
