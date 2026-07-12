import fs from "fs";
import path from "path";
import type { Request, Response, NextFunction } from "express";

/**
 * Structured logging for production monitoring.
 * - JSON format for easy parsing
 * - Auto-rotation to prevent disk exhaustion
 * - Request logging middleware
 */

type LogLevel = "INFO" | "WARN" | "ERROR" | "SECURITY";

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  ip?: string;
  userId?: number;
  method?: string;
  path?: string;
  statusCode?: number;
  duration?: number;
  userAgent?: string;
  extra?: Record<string, any>;
}

const LOG_DIR = path.resolve(process.cwd(), "logs");
const MAX_LOG_SIZE = 10 * 1024 * 1024; // 10MB per file
const MAX_LOG_FILES = 5;

// Ensure log directory exists
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

function getLogFilePath(): string {
  return path.join(LOG_DIR, "app.log");
}

function rotateIfNeeded() {
  const logPath = getLogFilePath();
  try {
    if (!fs.existsSync(logPath)) return;
    const stat = fs.statSync(logPath);
    if (stat.size < MAX_LOG_SIZE) return;

    // Rotate: app.log -> app.1.log -> app.2.log -> ...
    for (let i = MAX_LOG_FILES - 1; i >= 1; i--) {
      const from = path.join(LOG_DIR, `app.${i}.log`);
      const to = path.join(LOG_DIR, `app.${i + 1}.log`);
      if (fs.existsSync(from)) {
        if (i + 1 >= MAX_LOG_FILES) {
          fs.unlinkSync(from);
        } else {
          fs.renameSync(from, to);
        }
      }
    }
    fs.renameSync(logPath, path.join(LOG_DIR, "app.1.log"));
  } catch {
    // Silently continue if rotation fails
  }
}

function writeLog(entry: LogEntry) {
  try {
    rotateIfNeeded();
    const line = JSON.stringify(entry) + "\n";
    fs.appendFileSync(getLogFilePath(), line);
  } catch {
    // Fallback to console if file write fails
    console.error("[Logger] Failed to write log:", entry);
  }
}

export const logger = {
  info(message: string, extra?: Record<string, any>) {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: "INFO",
      message,
      extra,
    };
    writeLog(entry);
  },

  warn(message: string, extra?: Record<string, any>) {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: "WARN",
      message,
      extra,
    };
    writeLog(entry);
    console.warn(`[WARN] ${message}`);
  },

  error(message: string, extra?: Record<string, any>) {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: "ERROR",
      message,
      extra,
    };
    writeLog(entry);
    console.error(`[ERROR] ${message}`);
  },

  security(message: string, extra?: Record<string, any>) {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: "SECURITY",
      message,
      extra,
    };
    writeLog(entry);
    console.warn(`[SECURITY] ${message}`);
  },
};

/** Get client IP from request, handling proxies */
function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string") {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

/**
 * Request logging middleware.
 * Logs method, path, status, duration, IP for every API call.
 */
export function requestLogger() {
  return (req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();

    res.on("finish", () => {
      // Only log API requests to avoid noise from static files
      if (!req.path.startsWith("/api")) return;

      const duration = Date.now() - start;
      const entry: LogEntry = {
        timestamp: new Date().toISOString(),
        level: res.statusCode >= 500 ? "ERROR" : res.statusCode >= 400 ? "WARN" : "INFO",
        message: `${req.method} ${req.path} ${res.statusCode}`,
        ip: getClientIp(req),
        userId: (req.user as any)?.id,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        duration,
        userAgent: req.headers["user-agent"]?.slice(0, 200),
      };

      writeLog(entry);
    });

    next();
  };
}
