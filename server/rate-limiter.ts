import type { Request, Response, NextFunction } from "express";
import { db } from "./db";
import { bannedIps } from "@shared/schema";
import { logger } from "./logger";
import { storage } from "./storage";

/**
 * Production-grade sliding-window rate limiter.
 * No external dependencies — uses in-memory Map with auto-cleanup.
 * Designed for 10k-50k concurrent users.
 */

interface RateBucket {
  /** Timestamps of requests in the current window */
  hits: number[];
  /** When this bucket was last accessed */
  lastAccess: number;
}

interface RateLimiterOptions {
  /** Time window in milliseconds */
  windowMs: number;
  /** Max requests per window */
  max: number;
  /** Key extractor — defaults to IP */
  keyGenerator?: (req: Request) => string;
  /** Custom message */
  message?: string;
  /** Skip if returns true */
  skip?: (req: Request) => boolean;
  /** Auto-ban if limit exceeded this many times (0 to disable) */
  autoBanThreshold?: number;
}

class SlidingWindowRateLimiter {
  private buckets = new Map<string, RateBucket>();
  private cleanupInterval: ReturnType<typeof setInterval>;

  constructor(private options: RateLimiterOptions) {
    // Cleanup stale entries every 60s to prevent memory leaks
    this.cleanupInterval = setInterval(() => this.cleanup(), 60_000);
    // Allow GC if server shuts down
    if (this.cleanupInterval.unref) this.cleanupInterval.unref();
  }

  check(key: string): { allowed: boolean; remaining: number; resetMs: number } {
    const now = Date.now();
    const windowStart = now - this.options.windowMs;

    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { hits: [], lastAccess: now };
      this.buckets.set(key, bucket);
    }

    // Remove expired hits
    bucket.hits = bucket.hits.filter((t) => t > windowStart);
    bucket.lastAccess = now;

    if (bucket.hits.length >= this.options.max) {
      const oldestInWindow = bucket.hits[0];
      const resetMs = oldestInWindow + this.options.windowMs - now;
      return { allowed: false, remaining: 0, resetMs: Math.max(resetMs, 0) };
    }

    bucket.hits.push(now);
    return {
      allowed: true,
      remaining: this.options.max - bucket.hits.length,
      resetMs: this.options.windowMs,
    };
  }

  private cleanup() {
    const now = Date.now();
    const expiry = this.options.windowMs * 2;
    const keysToDelete: string[] = [];
    this.buckets.forEach((bucket, key) => {
      if (now - bucket.lastAccess > expiry) {
        keysToDelete.push(key);
      }
    });
    keysToDelete.forEach(key => this.buckets.delete(key));
  }

  destroy() {
    clearInterval(this.cleanupInterval);
    this.buckets.clear();
  }
}

function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string") {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

export const BANNED_CACHE = new Set<string>();

// ─── Violation tracker: đếm số lần IP vượt ngưỡng rate limit ──
interface ViolationEntry {
  count: number;       // số lần vượt ngưỡng trong chu kỳ hiện tại
  expiresAt: number;  // khi nào reset chu kỳ này
  penaltyLevel: number; // cấp độ phạt hiện tại (0=chưa bị ban, 1=5p, 2=10p, 3+=vĩnh viễn)
}
const violationTracker = new Map<string, ViolationEntry>();

export async function banIpPermanently(ip: string, reason: string) {
  BANNED_CACHE.add(ip);
  logger.security(`BAN triggered for IP: ${ip}. Reason: ${reason}`);
  try {
    await storage.banIp(ip, `[Auto-Ban] ${reason}`);
  } catch (error) {
    logger.error(`Failed to save banned IP to DB: ${error}`);
  }
}

export function createRateLimiter(options: RateLimiterOptions) {
  const limiter = new SlidingWindowRateLimiter(options);
  const keyGen = options.keyGenerator || getClientIp;
  const message = options.message || "Too many requests, please try again later.";

  return async (req: Request, res: Response, next: NextFunction) => {
    // 1. Loader.io & Bypass Headers (Cho phép test chịu tải vượt rào)
    const userAgent = String(req.headers["user-agent"] || "");
    const isLoaderIo = userAgent.toLowerCase().includes("loader.io") || userAgent.toLowerCase().includes("loaderio");
    const hasBypassHeader = req.headers["x-bypass-limit"] === "true" || req.headers["x-load-test"] === "true";
    if (isLoaderIo || hasBypassHeader) return next();

    // 2. Admin bypass via signed cookie
    if (req.signedCookies?.admin_bypass === "true") return next();
    if (options.skip?.(req)) return next();

    const ip = getClientIp(req);

    const key = keyGen(req);
    const result = limiter.check(key);

    // Always set rate limit headers
    res.setHeader("X-RateLimit-Limit", options.max);
    res.setHeader("X-RateLimit-Remaining", result.remaining);
    res.setHeader(
      "X-RateLimit-Reset",
      Math.ceil((Date.now() + result.resetMs) / 1000),
    );

    if (!result.allowed) {
      res.setHeader("Retry-After", Math.ceil(result.resetMs / 1000));
      
      // Progressive Auto-ban logic
      if (options.autoBanThreshold && options.autoBanThreshold > 0) {
        const now = Date.now();
        let tracker = violationTracker.get(ip);
        if (!tracker) {
          tracker = { count: 0, expiresAt: now + 10 * 60 * 1000, penaltyLevel: 0 };
          violationTracker.set(ip, tracker);
        } else if (tracker.expiresAt < now) {
          // Reset chu kỳ nhưng giữ penaltyLevel
          tracker.count = 0;
          tracker.expiresAt = now + 10 * 60 * 1000;
        }

        tracker.count++;

        if (tracker.count >= options.autoBanThreshold) {
          tracker.penaltyLevel++;
          tracker.count = 0;
          tracker.expiresAt = now + 10 * 60 * 1000;

          // Gọi ban → ghi vào DB và BANNED_CACHE
          await banIpPermanently(ip, "Spamming page reloads/requests excessively");
          logger.security(`Auto-Ban level ${tracker.penaltyLevel} for IP: ${ip}`);

          // Redirect → global middleware sẽ hiển thị trang HTML ban đẹp
          // Thêm query param để tránh cache của trình duyệt
          return res.redirect(303, "/?banned=true&t=" + Date.now());
        }
      }

      return res.status(429).json({ message });
    }

    next();
  };
}

// ─── Login brute-force tracker ─────────────────────────────────
interface FailedAttempt {
  count: number;
  firstAttempt: number;
  lastAttempt: number;
  lockedUntil: number;
}

interface FailureResult {
  count: number;
  locked: boolean;
  lockDuration: number;
}

class BruteForceProtection {
  private attempts = new Map<string, FailedAttempt>();
  private cleanupInterval: ReturnType<typeof setInterval>;

  constructor() {
    this.cleanupInterval = setInterval(() => this.cleanup(), 120_000);
    if (this.cleanupInterval.unref) this.cleanupInterval.unref();
  }

  /**
   * Record a failed attempt.
   * Returns: { count, needsCaptcha (>=3), locked (>=5), lockDuration }
   */
  recordFailure(key: string): FailureResult {
    const now = Date.now();
    let attempt = this.attempts.get(key);

    if (!attempt) {
      attempt = { count: 0, firstAttempt: now, lastAttempt: now, lockedUntil: 0 };
      this.attempts.set(key, attempt);
    }

    // Reset if it has been 1 hour since the LAST attempt
    if (now - attempt.lastAttempt > 60 * 60 * 1000) {
      attempt.count = 0;
      attempt.firstAttempt = now;
      attempt.lockedUntil = 0;
    }

    attempt.count++;
    attempt.lastAttempt = now;

    // 5+ failures → progressive lock (10 mins, 20 mins, 30 mins...)
    if (attempt.count >= 5) {
      const multiplier = attempt.count - 4; // count=5 -> 1 (10m), count=6 -> 2 (20m)...
      const lockDuration = multiplier * 10 * 60 * 1000;
      attempt.lockedUntil = now + lockDuration;
      return { count: attempt.count, locked: true, lockDuration };
    }

    return { count: attempt.count, locked: false, lockDuration: 0 };
  }

  /** Check if a key is currently locked. Returns remaining lock time in ms, 0 if not locked. */
  isLocked(key: string): number {
    const attempt = this.attempts.get(key);
    if (!attempt) return 0;
    const remaining = attempt.lockedUntil - Date.now();
    return remaining > 0 ? remaining : 0;
  }

  /** Clear attempts for a key (call on successful login) */
  clearAttempts(key: string) {
    this.attempts.delete(key);
  }

  private cleanup() {
    const now = Date.now();
    const keysToDelete: string[] = [];
    this.attempts.forEach((attempt, key) => {
      if (
        now - attempt.lastAttempt > 2 * 60 * 60 * 1000 &&
        attempt.lockedUntil < now
      ) {
        keysToDelete.push(key);
      }
    });
    keysToDelete.forEach(key => this.bucketsToDelete?.(key) || this.attempts.delete(key));
  }

  destroy() {
    clearInterval(this.cleanupInterval);
    this.attempts.clear();
  }
}

export const bruteForce = new BruteForceProtection();

/** Global middleware to block ALL requests if IP is locked */
export const ipLockMiddleware = (req: Request, res: Response, next: NextFunction) => {
  if (req.path === "/api/health" || req.path.startsWith("/vite-hmr")) return next();

  // Bỏ qua lock nếu là Loader.io
  const userAgent = String(req.headers["user-agent"] || "");
  if (userAgent.toLowerCase().includes("loader.io") || userAgent.toLowerCase().includes("loaderio")) {
    return next();
  }

  const ip = getClientIp(req);
  const ipLock = bruteForce.isLocked(`ip:${ip}`);
  if (ipLock > 0) {
    const minutes = Math.ceil(ipLock / 60000);
    return res.status(403).json({
      message: `Tài khoản bị khóa tạm thời. Thử lại sau ${minutes} phút.`,
      locked: true,
      lockMinutes: minutes
    });
  }
  next();
};

// ─── Pre-configured limiters ──────────────────────────────────

/** Burst: 15 req/5s/IP — chỉ tính /api requests */
export const burstLimiter = createRateLimiter({
  windowMs: 5 * 1000,
  max: 15,
  message: "Yêu cầu quá nhanh. Vui lòng chậm lại.",
  skip: (req) => req.path === "/api/health" || req.path.startsWith("/vite-hmr"),
  autoBanThreshold: 2,
});

// ─── Unban helper for admin endpoints ─────────────────────────
export function unbanIpFromCache(ip: string) {
  BANNED_CACHE.delete(ip);
  violationTracker.delete(ip);
}

export function unbanAllIpsFromCache() {
  BANNED_CACHE.clear();
  violationTracker.clear();
}

/** Page View: 6 lần tải trang trong 10 giây → vi phạm → ban tiến triển */
export const pageViewLimiter = createRateLimiter({
  windowMs: 10 * 1000,   // cửa sổ 10 giây
  max: 6,                // >6 lần reload trong 10s là spam
  message: "Bạn đang tải lại trang quá nhanh. Vui lòng chờ.",
  // Chỉ đếm request trang HTML, bỏ qua assets, api, dev HMR
  skip: (req) =>
    req.path.startsWith("/api") ||
    req.path.startsWith("/assets") ||
    req.path.startsWith("/vite-hmr") ||
    !!req.path.match(/\.(png|jpg|jpeg|gif|webp|svg|css|js|ico|woff|woff2|ttf|eot|map)$/),
  autoBanThreshold: 2,  // vi phạm 2 lần → ban IP tiến triển (5p → 10p → vĩnh viễn)
});

/** Global: 60 req/min/IP — reload bình thường 1 trang ~10 req, nên 60 req = ~6 lần reload/phút */
export const globalLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: "Quá nhiều request. Vui lòng thử lại sau 1 phút.",
  skip: (req) => req.path === "/api/health" || req.path.startsWith("/vite-hmr"),
  autoBanThreshold: 2, // Vượt 2 lần trong 5 phút → Ban
});

export const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many login attempts from this IP, please try again after 15 minutes",
});

/** Write operations: 40 req/min/IP */
export const writeLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 40,
  message: "Quá nhiều thao tác. Vui lòng chờ.",
});

/** Upload: 30 req/10min/IP */
export const uploadLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: "Quá nhiều lần upload. Vui lòng chờ.",
});
