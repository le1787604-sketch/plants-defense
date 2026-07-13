import express, { type Request, Response, NextFunction } from "express";
import cookieParser from "cookie-parser";
import compression from "compression";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { securityHeaders } from "./security";
import { csrfCookieSetter, csrfProtection } from "./csrf";
import { globalLimiter, burstLimiter, ipLockMiddleware, warmBanCache } from "./rate-limiter";
import { requestLogger, logger } from "./logger";
import { anomalyDetector } from "./anomaly-detector";
import { storage } from "./storage";
import { startDriveCleanup } from "./drive-cleanup";
import { startChannelMonitorScheduler } from "./channel-monitor";

// NODE_ENV is set by esbuild define at build time (production)
// or by the shell when running tsx in development

const app = express();

// ─── Global IP Ban Check ──────────────────────────────────────
app.use(async (req, res, next) => {
  try {
    const forwarded = req.headers["x-forwarded-for"];
    const ip = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : (req.ip || req.socket.remoteAddress || "unknown");
    
    if (await storage.isIpBanned(ip)) {
      return res.status(403).send("<h1>Access Denied</h1><p>IP của bạn đã bị cấm vĩnh viễn khỏi hệ thống.</p>");
    }
    next();
  } catch (err) {
    next(err);
  }
});
const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

// ─── Middleware Pipeline (order matters!) ──────────────────────

// 1. Compression — gzip/brotli for all responses (huge for 10k+ users)
app.use(compression());

// 2. Security headers
app.use(securityHeaders());

// 3. Body parsers — reduced limits for security
app.use(
  express.json({
    limit: "50mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);
app.use(express.urlencoded({ extended: false, limit: "50mb" }));

// 4. Cookie parser (needed for CSRF and signed cookies)
app.use(cookieParser(process.env.SESSION_SECRET || "pvz_fusion_secret_change_me_in_production"));

// 5. Structured request logging
app.use(requestLogger());

// 6-8. Security middleware — ONLY for /api/ routes
// (Static files, HTML pages, Vite HMR must not be rate-limited or CSRF-checked)
app.use("/api", anomalyDetector());
app.use("/api", ipLockMiddleware);
app.use("/api", burstLimiter, globalLimiter);
app.use(csrfCookieSetter());
app.use("/api", csrfProtection());

// ─── Logging helper (kept for backward compat) ────────────────
export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

// ─── Console request logger (dev convenience) ─────────────────
app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse).slice(0, 200)}`;
      }

      log(logLine);
    }
  });

  next();
});

// ─── Start server ─────────────────────────────────────────────
(async () => {
  await registerRoutes(httpServer, app);
  startDriveCleanup();
  startChannelMonitorScheduler();

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    logger.error(`Unhandled error: ${message}`, { stack: err.stack?.slice(0, 500) });

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // Request timeout — 30s for API, prevents slowloris
  httpServer.setTimeout(30_000);
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;

  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(port, "0.0.0.0", () => {
    log(`serving on port ${port}`);
    logger.info(`Server started on port ${port}`, { nodeEnv: process.env.NODE_ENV });
    // Warm up ban cache from DB so bans survive server restarts
    warmBanCache();
  });

  // ─── Graceful shutdown ────────────────────────────────────
  const shutdown = (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    httpServer.close(() => {
      logger.info("HTTP server closed");
      process.exit(0);
    });
    // Force exit after 10s if graceful shutdown fails
    setTimeout(() => {
      logger.error("Forced shutdown after timeout");
      process.exit(1);
    }, 10_000);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  // Catch unhandled rejections
  process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled Promise Rejection", {
      reason: String(reason),
    });
    console.error("FATAL ERROR: Unhandled Promise Rejection:", reason);
    process.exit(1);
  });
})();
