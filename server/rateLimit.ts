import type { Request, Response, NextFunction } from "express";
import { redis, redisReady, REDIS_PREFIX } from "./redis";
import { getSettingsRow } from "./core";

type RateConfig = {
  enabled: boolean;
  windowSec: number;
  max: number;
  authMax: number;
  lockSec: number;
};

const DEFAULT_CONFIG: RateConfig = {
  enabled: true,
  windowSec: 900,
  max: 300,
  authMax: 5,
  lockSec: 86400,
};

let cachedConfig: RateConfig | null = null;
let cachedAt = 0;

export function invalidateRateLimitConfig() {
  cachedConfig = null;
  cachedAt = 0;
}

async function getConfig(): Promise<RateConfig> {
  if (cachedConfig && Date.now() - cachedAt < 60000) return cachedConfig;
  try {
    const row: any = await getSettingsRow();
    cachedConfig = {
      enabled: row?.rateLimitEnabled !== false,
      windowSec: Number.isInteger(Number(row?.rateLimitWindowSeconds)) && Number(row.rateLimitWindowSeconds) > 0 ? Number(row.rateLimitWindowSeconds) : DEFAULT_CONFIG.windowSec,
      max: Number.isInteger(Number(row?.rateLimitMax)) && Number(row.rateLimitMax) > 0 ? Number(row.rateLimitMax) : DEFAULT_CONFIG.max,
      authMax: Number.isInteger(Number(row?.authRateLimitMax)) && Number(row.authRateLimitMax) > 0 ? Number(row.authRateLimitMax) : DEFAULT_CONFIG.authMax,
      lockSec: Number.isInteger(Number(row?.authLockoutSeconds)) && Number(row.authLockoutSeconds) > 0 ? Number(row.authLockoutSeconds) : DEFAULT_CONFIG.lockSec,
    };
  } catch {
    cachedConfig = DEFAULT_CONFIG;
  }
  cachedAt = Date.now();
  return cachedConfig;
}

function clientIp(req: Request): string {
  // Only trust proxy headers when explicitly enabled. This prevents clients from
  // spoofing their IP address to bypass rate limits.
  if (process.env.TRUST_PROXY === "true") {
    const forwarded = req.headers["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.trim()) return forwarded.split(",")[0].trim();
    if (Array.isArray(forwarded) && forwarded.length) return String(forwarded[0]).trim();
  }
  return req.socket?.remoteAddress || req.ip || "unknown";
}

export async function generalRateLimit(req: Request, res: Response, next: NextFunction) {
  if (!redisReady) return next();
  const cfg = await getConfig();
  if (!cfg.enabled) return next();
  const ip = clientIp(req);
  const key = REDIS_PREFIX + "rl:general:" + ip;
  try {
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, cfg.windowSec);
    if (count > cfg.max) {
      const ttl = await redis.ttl(key);
      res.setHeader("Retry-After", String(ttl > 0 ? ttl : cfg.windowSec));
      return res.status(429).json({ error: `Too many requests. Please try again in ${ttl > 0 ? ttl : cfg.windowSec} seconds.` });
    }
  } catch {
    // If Redis fails, allow the request.
  }
  next();
}

const AUTH_LOCK_MS: Record<number, number> = {
  1: 60 * 1000,
  2: 5 * 60 * 1000,
  3: 15 * 60 * 1000,
  4: 60 * 60 * 1000,
};

export async function authRateLimit(req: Request, res: Response, next: NextFunction) {
  if (!redisReady) return next();
  const cfg = await getConfig();
  if (!cfg.enabled) return next();
  const ip = clientIp(req);
  const key = REDIS_PREFIX + "rl:auth:fail:" + ip;

  try {
    const raw = await redis.get(key);
    if (raw) {
      const data = JSON.parse(raw);
      const now = Date.now();
      if (typeof data?.lockUntil === "number" && now < data.lockUntil) {
        const retry = Math.max(1, Math.ceil((data.lockUntil - now) / 1000));
        res.setHeader("Retry-After", String(retry));
        return res.status(423).json({ error: `Too many login attempts. Try again in ${retry} seconds.` });
      }
      if (typeof data?.lockUntil === "number" && now >= data.lockUntil) {
        await redis.del(key);
      }
    }
  } catch {
    // Ignore Redis errors and continue.
  }

  res.on("finish", () => {
    if (res.statusCode < 400) {
      redis.del(key).catch(() => {});
      return;
    }
    (async () => {
      try {
        const raw = await redis.get(key);
        const data = raw ? JSON.parse(raw) : { count: 0, lockUntil: 0 };
        const now = Date.now();
        if (typeof data?.lockUntil === "number" && now < data.lockUntil) return;
        const count = Number(data?.count || 0) + 1;
        const delayMs = count >= cfg.authMax
          ? cfg.lockSec * 1000
          : (AUTH_LOCK_MS[count] || AUTH_LOCK_MS[4]);
        const lockUntil = now + delayMs;
        const ttlSec = Math.max(60, Math.ceil(delayMs / 1000));
        await redis.set(key, JSON.stringify({ count, lockUntil }), { EX: ttlSec });
      } catch {
        // Ignore Redis errors.
      }
    })();
  });

  next();
}
