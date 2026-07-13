import type { Request, Response, NextFunction } from "express";
import { logger } from "./logger";

/**
 * Anomaly detection for suspicious behavior patterns.
 * Tracks per-IP activity and auto-blocks IPs exhibiting attack patterns.
 *
 * Detects:
 * - Excessive 4xx errors (path scanning, brute-force)
 * - Request rate spikes (too many requests per second)
 * - Suspicious user-agent patterns
 */

interface IpProfile {
  /** Count of 4xx responses in current window */
  errorCount: number;
  /** Total requests in current window */
  requestCount: number;
  /** Timestamps of recent requests (for req/sec tracking) */
  recentHits: number[];
  /** Window start time */
  windowStart: number;
  /** Blocked until timestamp */
  blockedUntil: number;
  /** Number of times blocked */
  penaltyLevel: number;
  /** Paths accessed (for scanning detection) */
  recentPaths: Set<string>;
}

const WINDOW_MS = 5 * 60 * 1000;    // 5-minute window
const MAX_ERRORS = 20;               // 20 errors in 5 min = suspicious (reduced from 50)
const MAX_UNIQUE_PATHS = 60;         // Scanning detection (reduced from 100)
const MAX_RPS = 30;                  // Max 30 requests/second per IP
const RPS_WINDOW_MS = 1000;          // 1-second window for RPS check
const BLOCK_DURATION = 30 * 60 * 1000; // Block for 30 minutes (increased from 15)

const profiles = new Map<string, IpProfile>();

// Cleanup stale profiles every 5 minutes
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  const toDelete: string[] = [];
  profiles.forEach((profile, ip) => {
    if (now - profile.windowStart > WINDOW_MS * 2 && profile.blockedUntil < now) {
      toDelete.push(ip);
    }
  });
  toDelete.forEach(ip => profiles.delete(ip));
}, 5 * 60 * 1000);
if (cleanupInterval.unref) cleanupInterval.unref();

function getIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string") return forwarded.split(",")[0].trim();
  return req.ip || req.socket.remoteAddress || "unknown";
}

function getOrCreateProfile(ip: string): IpProfile {
  const now = Date.now();
  let profile = profiles.get(ip);

  if (!profile || now - profile.windowStart > WINDOW_MS) {
    profile = {
      errorCount: 0,
      requestCount: 0,
      recentHits: [],
      windowStart: now,
      blockedUntil: profile?.blockedUntil ?? 0,
      penaltyLevel: profile?.penaltyLevel ?? 0,
      recentPaths: new Set(),
    };
    profiles.set(ip, profile);
  }

  return profile;
}

/**
 * Middleware: block suspicious IPs and track patterns.
 */
export function anomalyDetector() {
  return (req: Request, res: Response, next: NextFunction) => {
    // Admin bypass
    if (req.signedCookies?.admin_bypass === "true") return next();

    // Skip non-API routes and health checks
    if (!req.path.startsWith("/api")) return next();
    if (req.path === "/api/health") return next();

    const ip = getIp(req);
    const profile = getOrCreateProfile(ip);
    const now = Date.now();

    // Check if IP is blocked
    if (profile.blockedUntil > now) {
      const remainingMin = Math.ceil((profile.blockedUntil - now) / 60000);
      return res.status(403).json({
        message: `Truy cập bị chặn do hành vi bất thường. Thử lại sau ${remainingMin} phút.`,
      });
    }

    // ── Request Rate Check (per-second) ──────────────────────────
    const oneSecondAgo = now - RPS_WINDOW_MS;
    profile.recentHits = profile.recentHits.filter(t => t > oneSecondAgo);
    profile.recentHits.push(now);

    const applyPenalty = (reason: string) => {
      profile.penaltyLevel++;
      if (profile.penaltyLevel === 1) {
        profile.blockedUntil = now + 5 * 60 * 1000;
        logger.security(`Anomaly Temp Ban 5m: ${ip} - ${reason}`);
      } else if (profile.penaltyLevel === 2) {
        profile.blockedUntil = now + 10 * 60 * 1000;
        logger.security(`Anomaly Temp Ban 10m: ${ip} - ${reason}`);
      } else {
        const { banIpPermanently } = require("./rate-limiter");
        banIpPermanently(ip, reason);
        profile.blockedUntil = now + 999999999;
      }
    };

    if (profile.recentHits.length > MAX_RPS) {
      applyPenalty(`Request rate spike: ${profile.recentHits.length} req/s`);
      return res.status(429).json({
        message: `Tốc độ request quá cao. IP bị chặn tạm thời.`,
      });
    }

    profile.requestCount++;
    profile.recentPaths.add(req.path);

    // Track response status
    res.on("finish", () => {
      if (res.statusCode >= 400 && res.statusCode < 500) {
        profile.errorCount++;

        // Check for attack patterns — excessive 4xx errors
        if (profile.errorCount > MAX_ERRORS) {
          applyPenalty(`Excessive errors: ${profile.errorCount}`);
          profile.errorCount = 0; // reset to prevent spamming the penalty
        }
      }

      // Path scanning detection
      if (profile.recentPaths.size > MAX_UNIQUE_PATHS) {
        applyPenalty(`Path scanning: ${profile.recentPaths.size} paths`);
        profile.recentPaths.clear();
      }
    });

    // Suspicious user-agents
    const ua = req.headers["user-agent"] || "";
    if (isSuspiciousUa(ua)) {
      logger.security(`Suspicious user-agent from ${ip}: ${ua.slice(0, 100)}`);
      // Block outright for known attack tools
      applyPenalty(`Suspicious UA: ${ua.slice(0, 50)}`);
      return res.status(403).json({ message: "Công cụ tấn công bị chặn." });
    }

    next();
  };
}

function isSuspiciousUa(ua: string): boolean {
  const suspicious = [
    "sqlmap", "nikto", "nmap", "masscan",
    "dirbuster", "gobuster", "wpscan",
    "nuclei", "httprobe", "subfinder",
    "python-requests", "go-http-client",
    "zgrab", "curl/7", // Generic curl bots (keep curl/8+ for dev use)
  ];
  const lower = ua.toLowerCase();
  return suspicious.some((tool) => lower.includes(tool));
}

/** Get current anomaly stats */
export function getAnomalyStats() {
  const now = Date.now();
  let blockedCount = 0;
  let activeProfiles = 0;

  profiles.forEach((profile) => {
    if (now - profile.windowStart <= WINDOW_MS) {
      activeProfiles++;
      if (profile.blockedUntil > now) blockedCount++;
    }
  });

  return { activeProfiles, blockedCount, totalTracked: profiles.size };
}
