import type { Express } from "express";
import { createClient } from "redis";

const REDIS_URL: string = process.env.REDIS_URL ?? "";
if (!REDIS_URL) throw new Error("REDIS_URL is required. Add it to your .env file.");
export const redis = createClient({ url: REDIS_URL });
redis.on("error", err => console.error("Redis error:", err?.message || err));
export let redisReady = false;
redis.connect()
  .then(() => { redisReady = true; console.log("Redis connected"); })
  .catch(err => console.error("Redis connect failed:", err?.message || err));

export const REDIS_PREFIX = "billin:";
export const CACHE_TTL_DEFAULT = 300;

export async function cacheGet(key: string) {
  if (!redisReady) return null;
  try {
    const raw = await redis.get(REDIS_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export async function cacheSet(key: string, value: any, ttl = CACHE_TTL_DEFAULT) {
  if (!redisReady) return;
  try { await redis.set(REDIS_PREFIX + key, JSON.stringify(value), { EX: ttl }); } catch { /* ignore cache errors */ }
}

export async function cacheDel(...keys: string[]) {
  if (!redisReady) return;
  try { if (keys.length) await redis.del(keys.map(k => REDIS_PREFIX + k)); } catch { /* ignore */ }
}

export async function cacheDelPrefix(prefix: string) {
  if (!redisReady) return;
  try {
    const keys = await redis.keys(REDIS_PREFIX + prefix + "*");
    if (keys.length) await redis.del(keys);
  } catch { /* ignore */ }
}

export function cacheRoute(keyOrFn: string | ((req: any) => string), ttl = CACHE_TTL_DEFAULT) {
  return async (req: any, res: any, next: any) => {
    const key = typeof keyOrFn === "function" ? keyOrFn(req) : keyOrFn;
    const cached = await cacheGet(key);
    if (cached !== null) {
      res.setHeader("X-Cache", "HIT");
      return res.json(cached);
    }
    res.setHeader("X-Cache", "MISS");
    const origJson = res.json.bind(res);
    res.json = (body: any) => {
      if (res.statusCode < 400) cacheSet(key, body, ttl);
      return origJson(body);
    };
    next();
  };
}

// Invalidate cached data after successful writes.
export function registerCacheInvalidation(app: Express) {
  app.use((req, res, next) => {
  res.on("finish", () => {
    if (req.method === "GET" || res.statusCode >= 400) return;
    const p = req.path || "";
    if (p.startsWith("/api/settings")) cacheDel("settings:theme", "site:manifest", "email-templates");
    if (p.startsWith("/api/roles")) cacheDel("roles");
    if (p.startsWith("/api/categories")) { cacheDel("categories", "dashboard"); cacheDelPrefix("products:"); }
    if (p.startsWith("/api/products")) { cacheDel("dashboard"); cacheDelPrefix("products:"); }
    if (p.startsWith("/api/bills")) { cacheDel("dashboard"); cacheDelPrefix("bills:"); }
    if (p.startsWith("/api/users") || p === "/api/signup" || p.startsWith("/api/account")) cacheDel("users");
  });
  next();
});
}
