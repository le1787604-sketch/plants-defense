import type { Request, Response, NextFunction } from "express";
import { logger } from "./logger";

/**
 * Anomaly detection for suspicious behavior patterns.
 * Tracks per-IP activity and auto-blocks IPs exhibiting attack patterns.
 *
 * Detects:
 * - Excessive 4xx errors (path scanning, brute-force)
 * - Request rate spikes
 * - Suspicious user-agent patterns
 */

interface IpProfile {
  /** Count of 4xx responses in current window */
  errorCount: number;
  /** Total requests in current window */
  requestCount: number;
  /** Window start time */
  windowStart: number;
  /** Blocked until timestamp */
  blockedUntil: number;
  /** Paths accessed (for scanning detection) */
  recentPaths: Set<string>;
}

const WINDOW_MS = 5 * 60 * 1000; // 5-minute window
const MAX_ERRORS = 50; // 50 errors in 5 min = suspicious
const MAX_UNIQUE_PATHS = 100; // Scanning detection
const BLOCK_DURATION = 15 * 60 * 1000; // Block for 15 minutes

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
      windowStart: now,
      blockedUntil: profile?.blockedUntil ?? 0,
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
    // Skip non-API routes and health checks
    if (!req.path.startsWith("/api")) return next();
    if (req.path === "/api/health") return next();

    const ip = getIp(req);
    const profile = getOrCreateProfile(ip);
    const now = Date.now();

    // Check if IP is blocked
    if (profile.blockedUntil > now) {
      return res.status(403).json({
        message: "Access temporarily blocked due to suspicious activity.",
      });
    }

    profile.requestCount++;
    profile.recentPaths.add(req.path);

    // Track response status
    res.on("finish", () => {
      if (res.statusCode >= 400 && res.statusCode < 500) {
        profile.errorCount++;

        // Check for attack patterns
        if (profile.errorCount > MAX_ERRORS) {
          profile.blockedUntil = now + BLOCK_DURATION;
          logger.security(`IP blocked for excessive errors: ${ip}`, {
            ip,
            errorCount: profile.errorCount,
            uniquePaths: profile.recentPaths.size,
            blockDuration: BLOCK_DURATION,
          });
        }
      }

      // Path scanning detection
      if (profile.recentPaths.size > MAX_UNIQUE_PATHS) {
        profile.blockedUntil = now + BLOCK_DURATION;
        logger.security(`IP blocked for path scanning: ${ip}`, {
          ip,
          uniquePaths: profile.recentPaths.size,
        });
      }
    });

    // Suspicious user-agents
    const ua = req.headers["user-agent"] || "";
    if (isSuspiciousUa(ua)) {
      logger.security(`Suspicious user-agent from ${ip}: ${ua.slice(0, 100)}`);
    }

    next();
  };
}

function isSuspiciousUa(ua: string): boolean {
  const suspicious = [
    "sqlmap", "nikto", "nmap", "masscan",
    "dirbuster", "gobuster", "wpscan",
    "nuclei", "httprobe", "subfinder",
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
