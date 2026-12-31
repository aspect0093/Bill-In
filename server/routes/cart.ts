import type { Express } from "express";
import { eq, inArray } from "drizzle-orm";
import { db } from "../db";
import { cart, products } from "../db/schema";
import { auth, getActor, hasPermission } from "../core";
import { MSG } from "../constants";

const CART_ID = 1;
const MAX_ITEMS = 200;

function cleanQty(value: unknown): string {
  const digits = String(value ?? "").replace(/\D/g, "").slice(0, 6);
  return digits;
}

function cleanDiscount(value: unknown): string {
  const digits = String(value ?? "").replace(/\D/g, "").slice(0, 2);
  if (!digits) return "";
  return String(Math.min(99, Number(digits)));
}

async function getCartRow() {
  const rows = await db.select().from(cart).where(eq(cart.id, CART_ID));
  if (rows.length > 0) return rows[0];
  const [created] = await db.insert(cart).values({ id: CART_ID, items: [] }).returning();
  return created;
}

export function registerCartRoutes(app: Express) {
  app.get("/api/cart", auth, async (req: any, res) => {
    try {
      const actor = await getActor(req.user?.id);
      if (!hasPermission(actor, "manage_sales")) return res.status(403).json({ error: MSG.forbidden });
    } catch (e) {
      console.error(e);
      return res.status(500).json({ error: MSG.serverError });
    }
    try {
      const row = await getCartRow();
      res.json({ items: Array.isArray(row.items) ? row.items : [] });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: MSG.serverError });
    }
  });

  app.put("/api/cart", auth, async (req: any, res) => {
    try {
      const actor = await getActor(req.user?.id);
      if (!hasPermission(actor, "manage_sales")) return res.status(403).json({ error: MSG.forbidden });
      const input = Array.isArray(req.body?.items) ? req.body.items : null;
      if (!input) return res.status(400).json({ error: "Invalid cart data." });
      if (input.length > MAX_ITEMS) return res.status(400).json({ error: `Cart can have at most ${MAX_ITEMS} items.` });
      const productIds = [...new Set(
        input.map((item: any) => Number(item?.productId)).filter((id: number) => Number.isInteger(id) && id > 0)
      )] as number[];
      const productRows = productIds.length > 0 ? await db.select().from(products).where(inArray(products.id, productIds)) : [];
      const productMap = new Map(productRows.map(p => [p.id, p]));

      const items: any[] = [];
      const seen = new Set<string>();
      for (const raw of input) {
        const productId = Number(raw?.productId);
        const hasProduct = Number.isInteger(productId) && productId > 0;
        let item: any;
        if (hasProduct) {
          const product = productMap.get(productId);
          if (!product) continue; // product was deleted
          const key = `p-${productId}`;
          if (seen.has(key)) continue;
          seen.add(key);
          item = {
            key,
            productId,
            name: product.name,
            price: Number(product.price) || 0,
            stock: product.stock ?? null,
            imageUrl: product.imagePath || null,
            qty: cleanQty(raw?.qty),
            discount: cleanDiscount(raw?.discount),
          };
        } else {
          const key = String(raw?.key || "").slice(0, 80) || `c-${Date.now()}-${items.length}`;
          if (seen.has(key)) continue;
          seen.add(key);
          item = {
            key,
            productId: null,
            name: String(raw?.name ?? "").slice(0, 120),
            price: Math.max(0, Number(raw?.price) || 0),
            stock: null,
            imageUrl: null,
            qty: cleanQty(raw?.qty),
            discount: cleanDiscount(raw?.discount),
          };
        }
        items.push(item);
      }

      await getCartRow();
      await db.update(cart).set({ items, updatedAt: new Date() }).where(eq(cart.id, CART_ID));
      res.json({ items });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: MSG.serverError });
    }
  });

  app.delete("/api/cart", auth, async (req: any, res) => {
    try {
      const actor = await getActor(req.user?.id);
      if (!hasPermission(actor, "manage_sales")) return res.status(403).json({ error: MSG.forbidden });
      await getCartRow();
      await db.update(cart).set({ items: [], updatedAt: new Date() }).where(eq(cart.id, CART_ID));
      res.json({ items: [] });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: MSG.serverError });
    }
  });
}
