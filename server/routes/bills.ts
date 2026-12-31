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

export function registerBillsRoutes(app: Express) {
app.get("/api/bills", auth, cacheRoute(req => "bills:" + (req.originalUrl || ""), 30), async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_bills")) return res.status(403).json({ error: MSG.forbidden });
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);
    const cursor = Number(req.query.cursor) || 0;
    const search = String(req.query.search || "").trim().toLowerCase();
    const all = await db.select().from(bills).orderBy(desc(bills.id));
    let filtered = cursor > 0 ? all.filter(b => b.id < cursor) : all;
    if (search) filtered = filtered.filter(b => String(b.number || "").toLowerCase().includes(search) || String(b.id).includes(search));
    const page = filtered.slice(0, limit);
    const nextCursor = page.length === limit ? page[page.length - 1].id : null;
    res.json({ items: page.map(({ status: _status, ...rest }) => rest), nextCursor });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.get("/api/bills/:id", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_bills")) return res.status(403).json({ error: MSG.forbidden });
    const id = Number(req.params.id);
    const [bill] = await db.select().from(bills).where(eq(bills.id, id));
    if (!bill) return res.status(404).json({ error: "Bill not found" });
    const rows = await db.select().from(billItems).where(eq(billItems.billId, id)).orderBy(billItems.id);
    const productMap = Object.fromEntries((await db.select().from(products)).map(p => [p.id, p]));
    const items = rows.map(r => ({
      productId: r.productId,
      itemName: r.itemName,
      quantity: r.quantity,
      price: r.price,
      discount: r.discount,
      productName: r.productId ? productMap[r.productId]?.name : null,
    }));
    const { status: _status, ...billData } = bill;
    res.json({ ...billData, items });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.post("/api/bills", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_bills")) return res.status(403).json({ error: MSG.forbidden });
    const body = req.body || {};
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0 && !body.customTotal) return res.status(400).json({ error: MSG.missingBillFields });
    const phone = body.phone == null ? "" : String(body.phone).trim();
    const email = body.email == null ? "" : String(body.email).trim();
    if (phone.length > 20) return res.status(400).json({ error: "Phone number must be 20 characters or less." });
    if (email.length > 254) return res.status(400).json({ error: "Email must be 254 characters or less." });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Please enter a valid email address." });
    const number = `INV-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    let total = 0;
    const prepared: any[] = [];
    const productMap = Object.fromEntries((await db.select().from(products)).map(p => [p.id, p]));
    for (const it of items) {
      const qtyProvided = it.quantity == null || it.quantity === "" ? null : Number(it.quantity);
      const qty = qtyProvided != null ? Math.max(1, qtyProvided) : 1;
      const price = Number(it.price);
      if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: MSG.invalidPrice });
      const discount = Math.min(99, Math.max(0, Number(it.discount) || 0));
      if (it.productId) {
        const prod = productMap[Number(it.productId)];
        if (!prod) return res.status(400).json({ error: MSG.productNotFound });
      }
      const finalPrice = price * (1 - discount / 100);
      total += finalPrice * qty;
      prepared.push({ productId: it.productId ? Number(it.productId) : null, itemName: it.itemName ? String(it.itemName).trim() : null, quantity: qtyProvided, price: finalPrice.toFixed(2), discount, productName: it.productId ? productMap[Number(it.productId)]?.name : null });
    }
    if (body.customTotal !== undefined) {
      const ct = Number(body.customTotal);
      if (Number.isFinite(ct) && ct >= 0) total = ct;
    }
    const [created] = await db.insert(bills).values({ number, phone: phone || null, email: email || null, total: total.toFixed(2), status: "pending" }).returning();
    for (const p of prepared) {
      await db.insert(billItems).values({ billId: created.id, productId: p.productId, itemName: p.itemName || null, quantity: p.quantity, discount: p.discount, price: p.price });
      if (p.productId && p.quantity != null) {
        const prod = productMap[p.productId];
        if (prod && prod.stock != null && prod.stock > 0) {
          await db.update(products).set({ stock: Math.max(0, prod.stock - p.quantity) }).where(eq(products.id, p.productId));
        }
      }
    }
    res.status(201).json({ id: created.id, number: created.number, phone: created.phone, email: created.email, total: created.total, items: prepared });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.put("/api/bills/:id", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_bills")) return res.status(403).json({ error: MSG.forbidden });
    const id = Number(req.params.id);
    const existing = Number.isInteger(id) ? (await db.select().from(bills).where(eq(bills.id, id)))[0] : null;
    if (!existing) return res.status(404).json({ error: "Bill not found" });
    const body = req.body || {};
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0 && !body.customTotal) return res.status(400).json({ error: MSG.missingBillFields });
    const phone = body.phone == null ? "" : String(body.phone).trim();
    const email = body.email == null ? "" : String(body.email).trim();
    if (phone.length > 20) return res.status(400).json({ error: "Phone number must be 20 characters or less." });
    if (email.length > 254) return res.status(400).json({ error: "Email must be 254 characters or less." });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Please enter a valid email address." });
    let total = 0;
    const prepared: any[] = [];
    const productMap = Object.fromEntries((await db.select().from(products)).map(p => [p.id, p]));
    for (const it of items) {
      const qtyProvided = it.quantity == null || it.quantity === "" ? null : Number(it.quantity);
      const qty = qtyProvided != null ? Math.max(1, qtyProvided) : 1;
      const price = Number(it.price);
      if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: MSG.invalidPrice });
      const discount = Math.min(99, Math.max(0, Number(it.discount) || 0));
      if (it.productId) {
        const prod = productMap[Number(it.productId)];
        if (!prod) return res.status(400).json({ error: MSG.productNotFound });
      }
      const finalPrice = price * (1 - discount / 100);
      total += finalPrice * qty;
      prepared.push({ productId: it.productId ? Number(it.productId) : null, itemName: it.itemName ? String(it.itemName).trim() : null, quantity: qtyProvided, price: finalPrice.toFixed(2), discount, productName: it.productId ? productMap[Number(it.productId)]?.name : null });
    }
    if (body.customTotal !== undefined) {
      const ct = Number(body.customTotal);
      if (Number.isFinite(ct) && ct >= 0) total = ct;
    }
    const [updated] = await db.update(bills).set({ phone: phone || null, email: email || null, total: total.toFixed(2) }).where(eq(bills.id, id)).returning();
    await db.delete(billItems).where(eq(billItems.billId, id));
    for (const p of prepared) {
      await db.insert(billItems).values({ billId: id, productId: p.productId, itemName: p.itemName || null, quantity: p.quantity, discount: p.discount, price: p.price });
    }
    const { status: _status, ...billData } = updated;
    res.json({ ...billData, items: prepared });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});

app.delete("/api/bills/:id", auth, async (req: any, res) => {
  try {
    const actor = await getActor(req.user?.id);
    if (!hasPermission(actor, "manage_bills")) return res.status(403).json({ error: MSG.forbidden });
    const id = Number(req.params.id);
    const existing = Number.isInteger(id) ? (await db.select().from(bills).where(eq(bills.id, id)))[0] : null;
    if (!existing) return res.status(404).json({ error: "Bill not found" });
    await db.delete(billItems).where(eq(billItems.billId, id));
    await db.delete(bills).where(eq(bills.id, id));
    res.json({ ok: true, id });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: MSG.serverError });
  }
});
}
