import express, { type Request, Response, NextFunction } from "express";
import cookieParser from "cookie-parser";
import compression from "compression";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { securityHeaders } from "./security";
import { csrfCookieSetter, csrfProtection } from "./csrf";
import { globalLimiter, burstLimiter, ipLockMiddleware, pageViewLimiter } from "./rate-limiter";
import { requestLogger, logger } from "./logger";
import { anomalyDetector } from "./anomaly-detector";
import { storage } from "./storage";
import { pool } from "./db";
import { startDriveCleanup } from "./drive-cleanup";
import { startChannelMonitorScheduler } from "./channel-monitor";

// Auto-migrate: Add new columns for progressive ban system if they don't exist
pool.query(`
  ALTER TABLE banned_ips
    ADD COLUMN IF NOT EXISTS violation_count INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS expires_at TEXT;
`).then(() => {
  logger.info("DB migration: banned_ips columns ensured.");
}).catch((err: unknown) => {
  logger.error(`DB migration failed for banned_ips: ${err}`);
});

pool.query(`
  ALTER TABLE users
    ADD COLUMN IF NOT EXISTS google_id TEXT UNIQUE,
    ADD COLUMN IF NOT EXISTS reset_code TEXT,
    ADD COLUMN IF NOT EXISTS reset_expires TEXT,
    ADD COLUMN IF NOT EXISTS reset_attempts INTEGER NOT NULL DEFAULT 0;
`).then(() => {
  logger.info("DB migration: users columns ensured.");
}).catch((err: unknown) => {
  logger.error(`DB migration failed for users: ${err}`);
});

// NODE_ENV is set by esbuild define at build time (production)
// or by the shell when running tsx in development

pool.query(`
  ALTER TABLE fusions
    ADD COLUMN IF NOT EXISTS ingredient1_image TEXT,
    ADD COLUMN IF NOT EXISTS ingredient2_image TEXT,
    ADD COLUMN IF NOT EXISTS hp TEXT,
    ADD COLUMN IF NOT EXISTS damage TEXT,
    ADD COLUMN IF NOT EXISTS range TEXT;
`).then(() => {
  logger.info("DB migration: fusions columns ensured.");
}).catch((err: unknown) => {
  logger.error(`DB migration failed for fusions: ${err}`);
});

pool.query(`
  UPDATE fusions
  SET recipe = split_part(recipe, '~~IMG:', 1)
  WHERE recipe LIKE '%~~IMG:%';
`).then(() => {
  logger.info("DB migration: Cleaned up old ~~IMG: recipes.");
}).catch((err) => {
  logger.error("DB migration failed for cleaning up recipes:", err);
});



const app = express();


const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

// ─── Middleware Pipeline (order matters!) ──────────────────────

// 1. Compression — gzip level 6, threshold 1KB (best balance speed vs size)
app.use(compression({ level: 6, threshold: 1024 }));

// 2. Security headers
app.use(securityHeaders());

// 3. Body parsers — giảm limit xuống 10mb (50mb quá nhiều, dễ bị abuse)
app.use(
  express.json({
    limit: "10mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);
app.use(express.urlencoded({ extended: false, limit: "10mb" }));

// 4. Cookie parser (needed for CSRF and signed cookies)
app.use(cookieParser(process.env.SESSION_SECRET || "pvz_fusion_secret_change_me_in_production"));

// ─── Global IP Ban Check (after cookieParser so admin_bypass cookie is available) ───
app.use(async (req, res, next) => {
  try {
    // Admin bypass: nếu có signed cookie admin_bypass thì không ban
    if ((req as any).signedCookies?.admin_bypass === "true") return next();

    const forwarded = req.headers["x-forwarded-for"];
    const ip = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : (req.ip || req.socket.remoteAddress || "unknown");

    const banStatus = await storage.getBanStatus(ip);
    if (banStatus) {
      let banContactInfo = "";
      try {
        banContactInfo = await storage.getSetting("ban_contact_info");
      } catch(e) {}
      
      let title = "TÀI KHOẢN BỊ KHÓA VĨNH VIỄN";
      let messageHtml = `Địa chỉ IP của bạn đã bị <span style="color:#ef4444;font-weight:700;">cấm vĩnh viễn</span> do vi phạm nghiêm trọng điều khoản sử dụng.`;
      let primaryColor = "#dc2626";
      let gradStart = "#ef4444";
      let gradEnd = "#b91c1c";
      let bgGlow = "rgba(220,38,38,0.25)";
      let cardBorder = "rgba(220,38,38,0.35)";
      let textGlow = "rgba(220,38,38,0.8)";
      let isPermanent = true;
      let expiresAtMs = 0;

      if (banStatus.violationCount === 1) {
        title = "TẠM KHÓA TRUY CẬP";
        messageHtml = `Phát hiện hành vi bất thường. Địa chỉ IP của bạn bị <b>tạm khóa 5 phút</b>. Vui lòng chờ...`;
        primaryColor = "#16a34a";
        gradStart = "#22c55e";
        gradEnd = "#15803d";
        bgGlow = "rgba(22,163,74,0.25)";
        cardBorder = "rgba(22,163,74,0.35)";
        textGlow = "rgba(22,163,74,0.8)";
        isPermanent = false;
        expiresAtMs = parseInt(banStatus.expiresAt || "0", 10);
      } else if (banStatus.violationCount === 2) {
        title = "CẢNH BÁO VI PHẠM";
        messageHtml = `Bạn tiếp tục vi phạm. IP bị <b>tạm khóa 10 phút</b>. Lần vi phạm tiếp theo sẽ bị khóa vĩnh viễn!`;
        primaryColor = "#ca8a04";
        gradStart = "#eab308";
        gradEnd = "#a16207";
        bgGlow = "rgba(202,138,4,0.25)";
        cardBorder = "rgba(202,138,4,0.35)";
        textGlow = "rgba(202,138,4,0.8)";
        isPermanent = false;
        expiresAtMs = parseInt(banStatus.expiresAt || "0", 10);
      }

      return res.status(403).send(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Access Denied – PvZ Fusion Dex</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;800&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0a0a0f;
      font-family: 'Outfit', sans-serif;
      overflow: hidden;
      color: #fff;
    }
    .bg-glow {
      position: fixed; inset: 0; z-index: 0;
      background: radial-gradient(ellipse 80% 60% at 50% 0%, ${bgGlow} 0%, transparent 70%);
      pointer-events: none;
    }
    .grid {
      position: fixed; inset: 0; z-index: 0;
      background-image:
        linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px);
      background-size: 48px 48px;
      pointer-events: none;
    }
    .card {
      position: relative; z-index: 1;
      background: rgba(15,15,20,0.85);
      border: 1px solid ${cardBorder};
      border-radius: 20px;
      padding: 56px 52px;
      max-width: 520px;
      width: 90%;
      text-align: center;
      box-shadow: 0 0 60px rgba(0,0,0,0.4), 0 24px 64px rgba(0,0,0,0.6);
      backdrop-filter: blur(16px);
      animation: fadeIn 0.6s ease both;
    }
    @keyframes fadeIn { from { opacity:0; transform:translateY(24px); } to { opacity:1; transform:translateY(0); } }
    .icon {
      font-size: 72px;
      line-height: 1;
      margin-bottom: 20px;
      display: block;
      filter: drop-shadow(0 0 24px ${textGlow});
      animation: pulse 2s ease-in-out infinite;
    }
    @keyframes pulse { 0%,100%{transform:scale(1);} 50%{transform:scale(1.08);} }
    h1 {
      font-size: 2rem; font-weight: 800;
      background: linear-gradient(135deg, ${gradStart}, ${primaryColor}, ${gradEnd});
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      margin-bottom: 10px; letter-spacing: -0.5px;
    }
    .subtitle {
      font-size: 1rem; font-weight: 600;
      color: rgba(255,255,255,0.55);
      margin-bottom: 28px;
      text-transform: uppercase; letter-spacing: 2px;
    }
    .divider {
      width: 60px; height: 3px;
      background: linear-gradient(90deg, ${gradStart}, ${gradEnd});
      border-radius: 99px; margin: 0 auto 28px;
    }
    .message {
      font-size: 1rem; color: rgba(255,255,255,0.75);
      line-height: 1.7; margin-bottom: 32px;
    }
    .ip-badge {
      display: inline-block;
      background: ${bgGlow};
      border: 1px solid ${cardBorder};
      border-radius: 8px;
      padding: 8px 16px;
      font-size: 0.85rem;
      color: ${gradStart};
      font-family: monospace;
      margin-bottom: 28px;
      letter-spacing: 0.5px;
    }
    .appeal {
      font-size: 0.85rem; color: rgba(255,255,255,0.35);
      line-height: 1.6;
    }
    .appeal a {
      color: ${gradStart};
      text-decoration: none;
    }
    .appeal a:hover { text-decoration: underline; }
    
    /* Countdown Timer */
    .timer-container {
      margin-bottom: 28px;
      font-family: monospace;
      font-size: 1.5rem;
      font-weight: 800;
      color: ${primaryColor};
      background: rgba(0,0,0,0.3);
      padding: 12px 24px;
      border-radius: 12px;
      border: 1px solid ${cardBorder};
      display: inline-block;
      letter-spacing: 2px;
    }
    
    /* Contact Box */
    .contact-box {
      margin-top: 16px;
      padding: 14px 18px;
      background: ${bgGlow};
      border: 1px solid ${cardBorder};
      border-radius: 12px;
      color: #ffffff;
      font-size: 0.95rem;
      font-weight: 500;
      box-shadow: 0 0 15px ${bgGlow};
      animation: contactPulse 2s infinite alternate;
      max-width: 100%;
      box-sizing: border-box;
      overflow-wrap: break-word;
      word-wrap: break-word;
      word-break: break-all;
    }
    .contact-box a {
      color: #ffffff;
      font-weight: 700;
      text-decoration: underline;
      text-decoration-color: ${gradStart};
      text-underline-offset: 4px;
    }
    .contact-box a:hover {
      color: ${gradStart};
    }
    @keyframes contactPulse {
      0% { box-shadow: 0 0 10px ${bgGlow}; border-color: rgba(255,255,255,0.1); }
      100% { box-shadow: 0 0 25px ${cardBorder}; border-color: ${cardBorder}; }
    }
  </style>
</head>
<body>
  <div class="bg-glow"></div>
  <div class="grid"></div>
  <div class="card">
    <div class="icon">🚫</div>
    <h1>Access Denied</h1>
    <div class="subtitle">${title}</div>
    <div class="divider"></div>
    <div class="message">${messageHtml}</div>
    
    ${!isPermanent ? `
    <div class="timer-container" id="countdown">
      --:--
    </div>
    ` : ""}

    <div>
      <div class="ip-badge">🔒 IP: ${ip}</div>
    </div>
    <div class="appeal">
      Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ quản trị viên.
      ${banContactInfo ? '<div class="contact-box">' + banContactInfo + '</div>' : ""}

    </div>
  </div>

  ${!isPermanent ? `
  <script>
    const expiresAt = parseInt("${expiresAtMs}", 10);
    const countdownEl = document.getElementById("countdown");
    
    function updateTimer() {
      const now = Date.now();
      const diff = Math.max(0, Math.floor((expiresAt - now) / 1000));
      
      if (diff <= 0) {
        countdownEl.innerText = "00:00";
        window.location.reload();
        return;
      }
      
      const m = Math.floor(diff / 60).toString().padStart(2, "0");
      const s = (diff % 60).toString().padStart(2, "0");
      countdownEl.innerText = m + ":" + s;
    }
    
    updateTimer();
    setInterval(updateTimer, 1000);
  </script>
  ` : ""}
</body>
</html>`);
    }
    next();
  } catch (err) {
    next(err);
  }
});

// 5. Structured request logging
app.use(requestLogger());

// 6-8. Security middleware — ONLY for /api/ routes
// (Static files, HTML pages, Vite HMR must not be rate-limited or CSRF-checked)
app.use("/api", anomalyDetector());
app.use("/api", ipLockMiddleware);
app.use("/api", burstLimiter, globalLimiter);
app.use(csrfCookieSetter());
app.use("/api", csrfProtection());

// 9. Page View Limiter for HTML pages (blocks manual F5 spam)
app.use(pageViewLimiter);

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
