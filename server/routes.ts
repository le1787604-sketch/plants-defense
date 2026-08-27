import type { Express } from "express";
import type { Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import path from "path";
import express from "express";
import multer from "multer";
import { z } from "zod";
import fs from "fs";

import { setupAuth } from "./auth";
import { storage } from "./storage";
import {
  insertCategorySchema,
  insertCategoryItemSchema,
  insertContributionSchema,
  insertCommentSchema,
} from "@shared/schema";
import { api } from "@shared/routes";
import { registerObjectStorageRoutes } from "./replit_integrations/object_storage";
import { sanitizeObject, sanitizeString, forceHttpsUrl } from "./sanitize";
import { writeLimiter, uploadLimiter, unbanIpFromCache, unbanAllIpsFromCache } from "./rate-limiter";
import { cache, CacheKeys, CacheTTL } from "./cache";
import { logger } from "./logger";
import { getAnomalyStats } from "./anomaly-detector";
import { setWSS, broadcastNewContent, broadcastContentChange } from "./broadcast";
import {
  sendTelegramCode,
  loginTelegram,
  disconnectTelegram,
  reconnectTelegram,
  startListening,
  stopListening,
  getTelegramStatus,
  restoreDriveFile,
  type WatchedGroup,
} from "./telegram";
import { getBotLogs } from "./bot-logger";
import { resetAIClient } from "./ai";
import { verifyVideoSource } from "./scraper";
import { runChannelMonitor, getMonitorLogs, analyzeLatestVideo, analyzeSpecificVideo, bulkUpdateFusionImages, ChannelMonitorConfig } from "./channel-monitor";
import { isDriveReady, getDriveStorageInfo, resetDriveClient, getGoogleAuthUrl, exchangeAuthCode } from "./google-drive";
import { encryptString } from "./crypto";
import { runCleanup } from "./drive-cleanup";

async function seedDatabase() {
  const existingMods = await storage.getMods();
  if (existingMods.data.length === 0) {
    await storage.createMod({
      title: "Fusion Mod",
      version: "1.0.0",
      description:
        "PvZ Fusion Mod with a curated collection of fusions, downloads, and videos.",
      changelog:
        "- Initial release\n- Added FusionDex\n- Added basic admin panel\n- Upload support for images and files",
      imageUrl: "https://placehold.co/1200x630/1F2937/FFFFFF?text=Fusion+Mod",
      fileUrl: "#",
    });

    await storage.createMod({
      title: "Fusion Mod",
      version: "1.1.0",
      description:
        "Expanded content pack with balance tweaks and a bigger fusion roster.",
      changelog:
        "- Added new fusions\n- Balance adjustments\n- Improved UI polish",
      imageUrl: "https://placehold.co/1200x630/14532D/FFFFFF?text=Fusion+Mod+1.1",
      fileUrl: "#",
    });
  }

  const existingFusions = await storage.getFusions();
  if (existingFusions.data.length === 0) {
    await storage.createFusion({
      name: "Pea-nut",
      type: "Plant",
      recipe: "Peashooter + Wall-nut",
      ability: "Shoots peas while providing solid front-line protection.",
      imageUrl: "https://placehold.co/640x640/166534/FFFFFF?text=Pea-nut",
      fileUrl: null,
      videoUrl: null,
    });

    await storage.createFusion({
      name: "Sun-shroom",
      type: "Plant",
      recipe: "Sunflower + Puff-shroom",
      ability: "Generates sun and can poke nearby enemies at night.",
      imageUrl: "https://placehold.co/640x640/F59E0B/111827?text=Sun-shroom",
      fileUrl: null,
      videoUrl: null,
    });

    await storage.createFusion({
      name: "Cone Bruiser",
      type: "Zombie",
      recipe: "Conehead + Buckethead",
      ability: "Extra armor layers with a short burst charge attack.",
      imageUrl: "https://placehold.co/640x640/7C3AED/FFFFFF?text=Cone+Bruiser",
      fileUrl: null,
      videoUrl: null,
    });
  }

  const existingVideos = await storage.getVideos();
  if (existingVideos.length === 0) {
    await storage.createVideo({
      title: "Fusion Mod Showcase",
      thumbnailUrl: "https://placehold.co/1200x630/DC2626/FFFFFF?text=Showcase",
      youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      description:
        "A quick tour of the mod, new fusions, and how to install the pack.",
    });

    await storage.createVideo({
      title: "FusionDex Deep Dive",
      thumbnailUrl: "https://placehold.co/1200x630/2563EB/FFFFFF?text=FusionDex",
      youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      description:
        "Breaking down recipes and abilities, plus tips to build strong lineups.",
    });
  }
}

// ─── Helper: parse pagination params ──────────────────────────
function parsePagination(query: any): { page: number; limit: number; offset: number } {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 20));
  return { page, limit, offset: (page - 1) * limit };
}

export async function registerRoutes(
  httpServer: Server,
  app: Express,
): Promise<Server> {
  // ─── Loader.io Verification Routes ─────────────────────────
  app.get("/loaderio-d48268ec25273f7a00fc3a61633521a2.txt", (_req, res) => {
    res.type("text/plain").send("loaderio-d48268ec25273f7a00fc3a61633521a2");
  });
  app.get("/loaderio-d48268ec25273f7a00fc3a61633521a2.html", (_req, res) => {
    res.type("text/html").send("loaderio-d48268ec25273f7a00fc3a61633521a2");
  });
  app.get("/loaderio-d48268ec25273f7a00fc3a61633521a2/", (_req, res) => {
    res.type("text/plain").send("loaderio-d48268ec25273f7a00fc3a61633521a2");
  });
  app.get("/loaderio-d48268ec25273f7a00fc3a61633521a2", (_req, res) => {
    res.type("text/plain").send("loaderio-d48268ec25273f7a00fc3a61633521a2");
  });

  // Static folder for uploaded assets with 30-day cache
  app.use(
    "/api/uploads",
    express.static(path.join(process.cwd(), "client/public/uploads"), { maxAge: "30d" }),
  );

  // Ensure upload folder exists (multer will error if missing)
  const uploadDir = path.join(process.cwd(), "client/public/uploads");
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  // Also serve /uploads/ (non-api path) as alias
  app.use("/uploads", express.static(uploadDir, { maxAge: "30d" }));

  const uploadStorage = multer.diskStorage({
    destination: (_req: any, _file: any, cb: any) => {
      cb(null, uploadDir);
    },
    filename: (_req: any, file: any, cb: any) => {
      const uniqueSuffix =
        Date.now() + "-" + Math.round(Math.random() * 1e9).toString(10);
      cb(null, uniqueSuffix + path.extname(file.originalname));
    },
  });

  // File upload with type validation
  const ALLOWED_MIME_TYPES = [
    "image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml",
    "application/zip", "application/x-rar-compressed", "application/x-7z-compressed",
  ];

  const upload = multer({
    storage: uploadStorage,
    limits: {
      fileSize: 10 * 1024 * 1024, // 10MB
    },
    fileFilter: (_req: any, file: any, cb: any) => {
      if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error(`File type ${file.mimetype} not allowed`));
      }
    },
  });

  setupAuth(app);
  registerObjectStorageRoutes(app);

  const requireAdmin = (req: any, res: any, next: any) => {
    if (!req.isAuthenticated() || req.user?.role !== "ADMIN") {
      return res
        .status(403)
        .json({ message: "Forbidden: Admin access required" });
    }
    if (req.user?.adminSecret && !req.session.is2FAVerified) {
      return res.status(403).json({ message: "Forbidden: 2FA required", requires2FA: true });
    }
    next();
  };

  // Require any authenticated user
  const requireAuth = (req: any, res: any, next: any) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Authentication required" });
    }
    next();
  };

  // ─── Health Check (for monitoring / load balancers) ───────
  app.get("/api/health", (_req, res) => {
    const memUsage = process.memoryUsage();
    const cacheStats = cache.getStats();
    const anomalyStats = getAnomalyStats();
    res.json({
      status: "ok",
      uptime: Math.floor(process.uptime()),
      memory: {
        rss: Math.round(memUsage.rss / 1024 / 1024) + "MB",
        heap: Math.round(memUsage.heapUsed / 1024 / 1024) + "MB",
      },
      cache: cacheStats,
      security: anomalyStats,
      timestamp: new Date().toISOString(),
    });
  });

  // ─── Emergency Admin Promote (one-time, secured by SESSION_SECRET) ──
  // Usage: POST /api/promote-admin { email, secret }
  app.post("/api/promote-admin", async (req: any, res: any) => {
    const { email, secret } = req.body;
    const SESSION_SECRET = process.env.SESSION_SECRET || "";
    if (!secret || secret !== SESSION_SECRET) {
      return res.status(403).json({ message: "Sai secret." });
    }
    if (!email) return res.status(400).json({ message: "Thiếu email." });
    const ok = await storage.promoteToAdmin(email);
    if (!ok) return res.status(404).json({ message: "Không tìm thấy email." });
    return res.json({ message: `Đã nâng ${email} lên ADMIN thành công!` });
  });

  // ─── Emergency Reset Users (one-time, secured by SESSION_SECRET) ──
  app.post("/api/reset-users", async (req: any, res: any) => {
    const { secret } = req.body;
    const SESSION_SECRET = process.env.SESSION_SECRET || "";
    if (!secret || secret !== SESSION_SECRET) {
      return res.status(403).json({ message: "Sai secret." });
    }
    await storage.deleteAllUsers();
    return res.json({ message: "Đã xóa toàn bộ user trong database! Đăng ký tiếp theo sẽ là ADMIN." });
  });

  // ─── OG Image Proxy for Social Media Scrapers ───
  // Zalo/Facebook often reject direct Google Drive URLs for og:image.
  app.get("/api/og-image", async (req, res) => {
    const url = req.query.url as string;
    if (!url) return res.status(400).send("Missing url parameter");
    try {
      const response = await fetch(url);
      if (!response.ok) return res.status(response.status).send("Failed to fetch image");
      const buffer = await response.arrayBuffer();
      const contentType = response.headers.get("content-type") || "image/jpeg";
      res.set("Content-Type", contentType);
      res.set("Cache-Control", "public, max-age=31536000"); // Cache 1 year
      res.send(Buffer.from(buffer));
    } catch (e) {
      res.status(500).send("Error fetching image");
    }
  });

  // ─── SEO: robots.txt & sitemap.xml ───
  app.get("/robots.txt", (req, res) => {
    res.type("text/plain");
    res.send(`User-agent: *
Allow: /
Sitemap: https://${req.get("host")}/sitemap.xml`);
  });

  app.get("/sitemap.xml", async (req, res) => {
    try {
      const baseUrl = `https://${req.get("host")}`;
      let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>`;

      const [modsRes, fusionsRes, videosRes] = await Promise.all([
        storage.getMods(),
        storage.getFusions(),
        storage.getVideos()
      ]);

      modsRes.data.forEach(mod => {
        xml += `
  <url>
    <loc>${baseUrl}/mods/${mod.id}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`;
      });

      fusionsRes.data.forEach(fusion => {
        xml += `
  <url>
    <loc>${baseUrl}/dex/${fusion.id}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`;
      });

      videosRes.forEach(video => {
        xml += `
  <url>
    <loc>${baseUrl}/videos/${video.id}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`;
      });

      xml += `\n</urlset>`;
      res.header('Content-Type', 'application/xml');
      res.send(xml);
    } catch (e) {
      console.error("Sitemap error:", e);
      res.status(500).send("Error generating sitemap");
    }
  });

  // Maintenance Middleware
  app.use(async (req, res, next) => {
    try {
      // Use cache for maintenance check to avoid DB hit on every request
      let isMaintenance = cache.get<boolean>("maintenance:status");
      if (isMaintenance === null) {
        const maintenance = await storage.getSetting("maintenance");
        isMaintenance = maintenance === "true";
        cache.set("maintenance:status", isMaintenance, CacheTTL.SETTINGS);
      }

      const isAdmin = req.isAuthenticated() && (req.user as any)?.role === "ADMIN" && (!(req.user as any)?.adminSecret || req.session.is2FAVerified);

      const isApiRoute = req.path.startsWith("/api/");
      const isExemptApi = req.path.startsWith("/api/login")
        || req.path.startsWith("/api/user")
        || req.path.startsWith("/api/settings/servers")
        || req.path.startsWith("/api/health")
        || req.path.startsWith("/api/csrf");

      if (isMaintenance && !isAdmin) {
        if (isApiRoute && !isExemptApi) {
          return res.status(503).json({ message: "Đang bảo trì" });
        }
        // Show maintenance HTML for all frontend routes except /login
        if (!isApiRoute && req.path.indexOf(".") === -1 && req.path !== "/login") {
          const serversRaw = await storage.getSetting("servers");
          const servers: { id: string; name: string; url: string }[] = serversRaw ? JSON.parse(serversRaw) : [];
          // Premium Maintenance Page
          const serverRows = servers.map(s => {
            const safeName = sanitizeString(s.name, 100);
            const safeUrl = sanitizeString(s.url, 500);
            return `<a href="${safeUrl}" target="_blank" class="server-link">${safeName}</a>`;
          }).join("");

          return res.status(503).send(`
            <!DOCTYPE html>
            <html lang="vi">
            <head>
              <meta charset="UTF-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <title>Hệ thống đang bảo trì - PvZ Fusion Dex</title>
              <style>
                @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;700&display=swap');
                * { box-sizing: border-box; }
                body { 
                  font-family: 'Inter', sans-serif; 
                  display: flex; flex-direction: column; align-items: center; justify-content: center; 
                  min-height: 100vh; margin: 0; 
                  background-color: #05070a;
                  background-image: 
                    linear-gradient(rgba(34, 197, 94, 0.03) 1px, transparent 1px),
                    linear-gradient(90deg, rgba(34, 197, 94, 0.03) 1px, transparent 1px);
                  background-size: 50px 50px;
                  background-position: center center;
                  animation: bgScroll 20s linear infinite;
                  color: #e2e8f0; text-align: center; padding: 20px; 
                  overflow: hidden;
                }

                @keyframes bgScroll {
                  0% { background-position: 0 0; }
                  100% { background-position: 50px 50px; }
                }
                
                .card { 
                  position: relative; z-index: 1; max-width: 500px; width: 100%; 
                  background: rgba(8, 12, 17, 0.7);
                  backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
                  border: 1px solid rgba(34, 197, 94, 0.15);
                  border-radius: 24px;
                  padding: 48px 32px;
                  box-shadow: 0 20px 50px rgba(0,0,0,0.5), inset 0 0 0 1px rgba(255,255,255,0.02);
                  display: flex; flex-direction: column; align-items: center;
                }
                
                .card::before {
                  content: ''; position: absolute; top: -1px; left: 10%; width: 80%; height: 2px;
                  background: linear-gradient(90deg, transparent, rgba(34, 197, 94, 0.8), transparent);
                  opacity: 0.5;
                }
                
                .icon-wrapper {
                  margin: 0 auto 24px;
                  position: relative;
                  animation: iconGlitch 2.5s infinite;
                }
                .icon-wrapper svg { 
                  color: #ef4444; width: 84px; height: 84px; 
                  filter: drop-shadow(0 0 20px rgba(239, 68, 68, 0.8));
                  position: relative;
                }
                .icon-wrapper::before, .icon-wrapper::after {
                  content: '';
                  position: absolute;
                  top: 0; left: 0; width: 100%; height: 100%;
                  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23ff0055' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='10'%3E%3C/circle%3E%3Cline x1='4.93' y1='4.93' x2='19.07' y2='19.07'%3E%3C/line%3E%3C/svg%3E") center/84px no-repeat;
                  opacity: 0;
                }
                .icon-wrapper::before {
                  animation: iconGhostRed 2.5s infinite;
                  filter: drop-shadow(0 0 10px #ff0055);
                }
                .icon-wrapper::after {
                  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2300ffea' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='10'%3E%3C/circle%3E%3Cline x1='4.93' y1='4.93' x2='19.07' y2='19.07'%3E%3C/line%3E%3C/svg%3E");
                  animation: iconGhostCyan 2.5s infinite;
                  filter: drop-shadow(0 0 10px #00ffea);
                }

                @keyframes iconGlitch {
                  0%, 80%, 100% { transform: translate(0,0); filter: drop-shadow(0 0 20px rgba(239,68,68,0.8)); }
                  81%  { transform: translate(-6px, 2px) skewX(-8deg); filter: drop-shadow(-4px 0 #ff0055) drop-shadow(4px 0 #00ffea); }
                  83%  { transform: translate(6px, -2px) skewX(6deg);  filter: drop-shadow(4px 0 #ff0055) drop-shadow(-4px 0 #00ffea); }
                  85%  { transform: translate(-3px, 3px) skewX(-3deg); filter: drop-shadow(-2px 0 #ff0055) drop-shadow(2px 0 #00ffea); }
                  87%  { transform: translate(0,0); filter: drop-shadow(0 0 30px rgba(239,68,68,1)); }
                  88%  { transform: translate(4px, -4px); filter: drop-shadow(3px 0 #ff0055); }
                  90%  { transform: translate(0,0); filter: drop-shadow(0 0 20px rgba(239,68,68,0.8)); }
                }
                @keyframes iconGhostRed {
                  0%, 80%, 100% { opacity: 0; transform: translate(0,0); }
                  81%  { opacity: 0.7; transform: translate(-7px, 2px); }
                  83%  { opacity: 0.7; transform: translate(7px, -2px); }
                  85%  { opacity: 0.5; transform: translate(-3px, 0); }
                  87%  { opacity: 0; }
                  88%  { opacity: 0.6; transform: translate(5px, -5px); }
                  90%  { opacity: 0; }
                }
                @keyframes iconGhostCyan {
                  0%, 80%, 100% { opacity: 0; transform: translate(0,0); }
                  81%  { opacity: 0.7; transform: translate(7px, -2px); }
                  83%  { opacity: 0.7; transform: translate(-7px, 2px); }
                  85%  { opacity: 0.5; transform: translate(3px, 0); }
                  87%  { opacity: 0; }
                  88%  { opacity: 0.6; transform: translate(-5px, 5px); }
                  90%  { opacity: 0; }
                }
                
                h1 {
                  margin: 0; font-size: 2.5rem; font-weight: 800;
                  color: #4ade80;
                  text-transform: uppercase;
                  letter-spacing: 2px;
                  position: relative;
                  animation: glitchText 3s infinite;
                }
                h1::before, h1::after {
                  content: attr(data-text);
                  position: absolute;
                  top: 0; left: 0; width: 100%;
                  overflow: hidden;
                }
                h1::before {
                  color: #ff0055;
                  animation: glitchTop 3s infinite;
                  clip-path: polygon(0 0, 100% 0, 100% 35%, 0 35%);
                  transform: translateX(-3px);
                  opacity: 0.8;
                }
                h1::after {
                  color: #00ffea;
                  animation: glitchBot 3s infinite;
                  clip-path: polygon(0 65%, 100% 65%, 100% 100%, 0 100%);
                  transform: translateX(3px);
                  opacity: 0.8;
                }
                @keyframes glitchText {
                  0%, 75%, 100% { text-shadow: 0 0 20px rgba(74,222,128,0.6); transform: none; }
                  76%  { text-shadow: -6px 0 #ff0055, 6px 0 #00ffea; transform: skewX(-4deg) translateX(-3px); }
                  77%  { text-shadow: 6px 0 #ff0055, -6px 0 #00ffea; transform: skewX(4deg)  translateX(3px); }
                  78%  { text-shadow: -3px 0 #ff0055, 3px 0 #00ffea; transform: skewX(-2deg); }
                  79%  { text-shadow: 0 0 20px rgba(74,222,128,0.6); transform: none; }
                  80%  { text-shadow: -8px 0 #ff0055, 8px 0 #00ffea; transform: skewX(-6deg) translateX(-5px); }
                  81%  { text-shadow: 0 0 20px rgba(74,222,128,0.6); transform: none; }
                  95%  { text-shadow: -5px 0 #ff0055, 5px 0 #00ffea; transform: skewX(3deg); }
                  96%  { text-shadow: 5px 0 #ff0055, -5px 0 #00ffea; transform: skewX(-3deg); }
                  97%  { text-shadow: 0 0 20px rgba(74,222,128,0.6); transform: none; }
                }
                @keyframes glitchTop {
                  0%, 75%, 100% { transform: translateX(0); opacity: 0; }
                  76%  { transform: translateX(-8px) skewX(-6deg); opacity: 0.9; clip-path: polygon(0 0, 100% 0, 100% 40%, 0 40%); }
                  77%  { transform: translateX(8px)  skewX(5deg);  opacity: 0.9; clip-path: polygon(0 10%, 100% 10%, 100% 50%, 0 50%); }
                  78%  { transform: translateX(-4px) skewX(-2deg); opacity: 0.8; }
                  79%  { transform: translateX(0); opacity: 0; }
                  80%  { transform: translateX(-10px) skewX(-8deg); opacity: 0.95; clip-path: polygon(0 0, 100% 0, 100% 35%, 0 35%); }
                  81%  { opacity: 0; }
                  95%  { transform: translateX(-6px) skewX(-4deg); opacity: 0.85; }
                  96%  { transform: translateX(6px)  skewX(4deg);  opacity: 0.85; }
                  97%  { opacity: 0; }
                }
                @keyframes glitchBot {
                  0%, 75%, 100% { transform: translateX(0); opacity: 0; }
                  76%  { transform: translateX(8px)  skewX(6deg);  opacity: 0.9; clip-path: polygon(0 60%, 100% 60%, 100% 100%, 0 100%); }
                  77%  { transform: translateX(-8px) skewX(-5deg); opacity: 0.9; clip-path: polygon(0 55%, 100% 55%, 100% 100%, 0 100%); }
                  78%  { transform: translateX(4px)  skewX(2deg);  opacity: 0.8; }
                  79%  { opacity: 0; }
                  80%  { transform: translateX(10px) skewX(8deg);  opacity: 0.95; clip-path: polygon(0 65%, 100% 65%, 100% 100%, 0 100%); }
                  81%  { opacity: 0; }
                  95%  { transform: translateX(6px)  skewX(4deg);  opacity: 0.85; }
                  96%  { transform: translateX(-6px) skewX(-4deg); opacity: 0.85; }
                  97%  { opacity: 0; }
                }

                .subtitle {
                  margin: 12px 0 24px;
                  font-family: 'JetBrains Mono', monospace;
                  font-size: 0.95rem;
                  color: #94a3b8;
                  font-weight: 700;
                  text-transform: uppercase;
                  letter-spacing: 4px;
                  position: relative;
                  display: inline-block;
                  animation: glitchSub 4s infinite;
                }
                .subtitle::before {
                  content: attr(data-text);
                  position: absolute;
                  top: 0; left: 0;
                  color: #ff0055;
                  animation: glitchSubSlide 4s infinite;
                  opacity: 0;
                }
                @keyframes glitchSub {
                  0%, 85%, 100% { clip-path: none; transform: none; }
                  87% { clip-path: polygon(0 20%, 100% 20%, 100% 60%, 0 60%); transform: skewX(-5deg) translateX(3px); }
                  89% { clip-path: polygon(0 0, 100% 0, 100% 40%, 0 40%); transform: skewX(3deg) translateX(-2px); }
                  91% { clip-path: none; transform: none; }
                }
                @keyframes glitchSubSlide {
                  0%, 85%, 100% { opacity: 0; }
                  87% { opacity: 0.7; transform: translateX(-4px) skewX(-3deg); }
                  90% { opacity: 0; }
                }
                .subtitle::after {
                  content: ''; position: absolute; right: -10px; top: 50%; transform: translateY(-50%);
                  width: 6px; height: 16px; background-color: #4ade80;
                  animation: blink 1s step-end infinite;
                }
                @keyframes blink { 50% { opacity: 0; } }

                .scanlines {
                  position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                  pointer-events: none; z-index: 0;
                  background: repeating-linear-gradient(
                    0deg,
                    transparent,
                    transparent 2px,
                    rgba(0,0,0,0.08) 2px,
                    rgba(0,0,0,0.08) 4px
                  );
                  animation: scanMove 8s linear infinite;
                }
                @keyframes scanMove {
                  0% { background-position: 0 0; }
                  100% { background-position: 0 100px; }
                }

                .divider {
                  width: 60px;
                  height: 3px;
                  background: linear-gradient(90deg, transparent, #22c55e, transparent);
                  border-radius: 2px;
                  margin: 0 auto 32px;
                  box-shadow: 0 0 15px rgba(34, 197, 94, 0.8);
                }
                
                p.desc { 
                  color: #94a3b8; font-size: 1.05rem; line-height: 1.7; margin: 0 0 36px; 
                  font-weight: 400;
                }
                
                .servers-list { display: flex; flex-direction: column; gap: 16px; width: 100%; }
                .server-link {
                  display: flex; align-items: center; justify-content: center;
                  padding: 16px; 
                  background: rgba(11, 15, 21, 0.8);
                  border: 1px solid rgba(34, 197, 94, 0.2); 
                  border-radius: 14px;
                  color: #4ade80; text-decoration: none; font-weight: 600;
                  transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                  font-size: 1.05rem;
                  position: relative;
                  overflow: hidden;
                  letter-spacing: 0.5px;
                }
                .server-link::before {
                  content: ''; position: absolute; top: 0; left: -100%; width: 100%; height: 100%;
                  background: linear-gradient(90deg, transparent, rgba(74, 222, 128, 0.15), transparent);
                  transition: all 0.6s ease;
                }
                .server-link::after {
                  content: ''; position: absolute; bottom: 0; left: 0; width: 0%; height: 2px;
                  background-color: #4ade80;
                  transition: width 0.4s ease;
                }
                .server-link:hover {
                  background: rgba(20, 30, 25, 0.9); 
                  border-color: rgba(74, 222, 128, 0.5);
                  box-shadow: 0 10px 30px rgba(34, 197, 94, 0.15);
                  transform: translateY(-4px);
                  color: #ffffff;
                }
                .server-link:hover::before {
                  left: 100%;
                }
                .server-link:hover::after {
                  width: 100%;
                }
                
                .noise {
                  position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                  pointer-events: none; z-index: 0;
                  opacity: 0;
                  animation: noiseFlicker 6s steps(1) infinite;
                  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
                  background-size: cover;
                }
                @keyframes noiseFlicker {
                  0%, 90%, 100% { opacity: 0; }
                  91% { opacity: 0.04; }
                  93% { opacity: 0.02; }
                  95% { opacity: 0.05; }
                  97% { opacity: 0.02; }
                }
              </style>
            </head>
            <body>
              <div class="scanlines"></div>
              <div class="noise"></div>
              <div class="card">
                <div class="icon-wrapper">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>
                </div>
                <h1 data-text="Hệ Thống">Hệ Thống</h1>
                <div class="subtitle" data-text="Đang Bảo Trì">Đang Bảo Trì</div>
                <div class="divider"></div>
                
                <p class="desc">Website đang được nâng cấp để mang lại trải nghiệm tốt hơn.<br>Bạn có thể tiếp tục chơi game thông qua các máy chủ dự phòng dưới đây.</p>
                
                ${servers.length > 0 ? `
                <div class="servers-list">
                  ${serverRows}
                </div>
                ` : ''}
              </div>
            </body>
            </html>
          `);
        }
      }
      next();
    } catch (err) {
      next(err);
    }
  });


  // ─── Search API (optimized: DB-level query) ───────────────
  app.get("/api/search", async (req, res) => {
    const q = sanitizeString(String(req.query.q ?? ""), 100).toLowerCase();
    if (!q || q.length < 1) return res.json([]);

    // Check cache first
    const cacheKey = CacheKeys.search(q);
    const cached = cache.get<any[]>(cacheKey);
    if (cached) return res.json(cached);

    const [mods, fusions, videos] = await Promise.all([
      storage.getMods(),
      storage.getFusions(),
      storage.getVideos(),
    ]);

    const results: { type: string; id: number; title: string; subtitle: string; imageUrl: string }[] = [];
    for (const m of mods.data) {
      if (m.title.toLowerCase().includes(q) || (m.description ?? "").toLowerCase().includes(q)) {
        results.push({ type: "mod", id: m.id, title: m.title, subtitle: `v${m.version}`, imageUrl: m.imageUrl ?? "" });
      }
    }
    for (const f of fusions.data) {
      if (f.name.toLowerCase().includes(q) || (f.recipe ?? "").toLowerCase().includes(q) || (f.ability ?? "").toLowerCase().includes(q)) {
        results.push({ type: "fusion", id: f.id, title: f.name, subtitle: f.type, imageUrl: f.imageUrl ?? "" });
      }
    }
    for (const v of videos) {
      if (v.title.toLowerCase().includes(q) || (v.description ?? "").toLowerCase().includes(q)) {
        results.push({ type: "video", id: v.id, title: v.title, subtitle: "Video", imageUrl: v.thumbnailUrl ?? "" });
      }
    }

    const limited = results.slice(0, 12);
    cache.set(cacheKey, limited, CacheTTL.SEARCH);
    res.json(limited);
  });

  // ─── Notifications (cached) ───────────────────────────────
  app.get("/api/notifications", async (req, res) => {
    const cached = cache.get<any[]>(CacheKeys.notifications);
    if (cached) return res.json(cached);

    const [mods, fusions] = await Promise.all([
      storage.getMods(),
      storage.getFusions(),
    ]);
    const results: { id: number; type: string; entityId: number; title: string; description: string; imageUrl: string; url: string; createdAt: string }[] = [];
    let idCounter = 1;
    for (const m of mods.data) {
      if (!m.createdAt) continue;
      results.push({ id: idCounter++, type: "MOD", entityId: m.id, title: m.title, description: "Bản mod mới đã được cập nhật!", imageUrl: m.imageUrl ?? "", url: `/mods/${m.id}`, createdAt: m.createdAt });
    }
    for (const f of fusions.data) {
      if (!f.createdAt) continue;
      results.push({ id: idCounter++, type: "FUSION", entityId: f.id, title: f.name, description: `${f.type === "Plant" ? "Thực vật" : "Zombie"} lai mới đã xuất hiện!`, imageUrl: f.imageUrl ?? "", url: `/dex/${f.id}`, createdAt: f.createdAt });
    }
    results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const limited = results.slice(0, 10);
    cache.set(CacheKeys.notifications, limited, CacheTTL.NOTIFICATIONS);
    res.json(limited);
  });

  // ─── Security API ─────────────────────────────────────────
  app.get("/api/security/banned-ips", requireAdmin, async (req, res) => {
    const ips = await storage.getBannedIps();
    res.json(ips);
  });

  app.delete("/api/security/banned-ips/:ip", requireAdmin, writeLimiter, async (req, res) => {
    const ip = req.params.ip as string;
    await storage.unbanIp(ip);
    res.status(204).send();
  });

  app.delete("/api/security/banned-ips", requireAdmin, writeLimiter, async (_req, res) => {
    await storage.unbanAllIps();
    res.status(204).send();
  });

  // ─── Telegram Bot API ─────────────────────────────────────
  // Save API keys (Gemini, OpenAI, Telegram) and Model
  app.post("/api/bot/config", requireAdmin, writeLimiter, async (req, res) => {
    const { geminiApiKey, openaiApiKey, aiModel, telegramApiId, telegramApiHash, googleDriveCredentials, videoScrapeUrl, videoScrapeUrl2 } = req.body;
    if (geminiApiKey !== undefined) {
      await storage.setSetting("gemini_api_key", geminiApiKey);
    }
    if (openaiApiKey !== undefined) {
      await storage.setSetting("openai_api_key", openaiApiKey);
    }
    if (aiModel) {
      await storage.setSetting("ai_model", aiModel);
    }
    if (geminiApiKey !== undefined || openaiApiKey !== undefined || aiModel) {
      resetAIClient();
    }
    if (telegramApiId) await storage.setSetting("telegram_api_id", String(telegramApiId));
    if (telegramApiHash) await storage.setSetting("telegram_api_hash", telegramApiHash);

    if (googleDriveCredentials !== undefined) {
      await storage.setSetting("google_drive_credentials", googleDriveCredentials);
      resetDriveClient();
    }
    if (videoScrapeUrl !== undefined) {
      await storage.setSetting("video_scrape_url", videoScrapeUrl);
    }
    if (videoScrapeUrl2 !== undefined) {
      await storage.setSetting("video_scrape_url_2", videoScrapeUrl2);
    }

    res.json({ success: true });
  });

  // Verify Gemini API Key and auto-detect best model
  app.post("/api/bot/verify-gemini", requireAdmin, writeLimiter, async (req, res) => {
    const { apiKey } = req.body;
    if (!apiKey) return res.status(400).json({ message: "API Key required" });
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
      if (!response.ok) {
        throw new Error("Invalid API Key or API error");
      }
      const data = await response.json();
      const models = data.models || [];
      // Filter models that support generation
      const genModels = models.filter((m: any) => m.supportedGenerationMethods?.includes("generateContent"));

      let bestModel = "gemini-1.5-flash";
      const modelNames = genModels.map((m: any) => m.name.replace('models/', ''));

      if (modelNames.includes("gemini-2.5-flash")) bestModel = "gemini-2.5-flash";
      else if (modelNames.includes("gemini-2.0-flash")) bestModel = "gemini-2.0-flash";
      else if (modelNames.includes("gemini-1.5-pro")) bestModel = "gemini-1.5-pro";
      else if (modelNames.includes("gemini-1.5-flash")) bestModel = "gemini-1.5-flash";
      else if (modelNames.length > 0) bestModel = modelNames[0];

      res.json({ success: true, model: bestModel, availableModels: modelNames });
    } catch (e: any) {
      res.status(400).json({ success: false, message: e.message });
    }
  });

  app.get("/api/bot/config", requireAdmin, async (_req, res) => {
    const aiModel = await storage.getSetting("ai_model");
    const geminiKey = await storage.getSetting("gemini_api_key");
    const openaiKey = await storage.getSetting("openai_api_key");
    const apiId = await storage.getSetting("telegram_api_id");
    const apiHash = await storage.getSetting("telegram_api_hash");
    const phone = await storage.getSetting("telegram_phone");
    const sourceGroupsRaw = await storage.getSetting("telegram_source_groups");
    const googleDriveCreds = await storage.getSetting("google_drive_credentials");
    const videoScrapeUrl = await storage.getSetting("video_scrape_url");
    const videoScrapeUrl2 = await storage.getSetting("video_scrape_url_2");

    let sourceGroups: WatchedGroup[] = [];
    try { if (sourceGroupsRaw) sourceGroups = JSON.parse(sourceGroupsRaw); } catch { }

    res.json({
      aiModel: aiModel || "gemini-1.5-flash",
      geminiApiKey: geminiKey ? "****" + geminiKey.slice(-4) : null,
      openaiApiKey: openaiKey ? "****" + openaiKey.slice(-4) : null,
      telegramApiId: apiId || null,
      telegramApiHash: apiHash ? "****" + apiHash.slice(-4) : null,
      telegramPhone: phone || null,
      googleDriveCredentials: googleDriveCreds ? "****" : null,
      videoScrapeUrl: videoScrapeUrl || null,
      videoScrapeUrl2: videoScrapeUrl2 || null,
      sourceGroups,
      status: getTelegramStatus(),
    });
  });

  // Verify Channel / Video Source functionality
  app.post("/api/bot/verify-source", requireAdmin, writeLimiter, async (req, res) => {
    const { url } = req.body;
    if (!url) return res.status(400).json({ message: "URL is required" });

    const result = await verifyVideoSource(url);
    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json({ message: result.error || "Lỗi kiểm tra kênh" });
    }
  });

  // Telegram: Send verification code
  app.post("/api/bot/telegram/send-code", requireAdmin, writeLimiter, async (req, res) => {
    const { phoneNumber } = req.body;
    const apiIdStr = await storage.getSetting("telegram_api_id");
    const apiHash = await storage.getSetting("telegram_api_hash");

    if (!apiIdStr || !apiHash) {
      return res.status(400).json({ message: "Telegram API credentials not configured" });
    }
    if (!phoneNumber) {
      return res.status(400).json({ message: "Phone number required" });
    }

    const result = await sendTelegramCode(parseInt(apiIdStr), apiHash, phoneNumber);
    if (result.success) {
      res.json({ success: true });
    } else {
      res.status(400).json({ message: result.error });
    }
  });

  // Telegram: Login with code
  app.post("/api/bot/telegram/login", requireAdmin, writeLimiter, async (req, res) => {
    const { phoneNumber, code, password } = req.body;
    const apiIdStr = await storage.getSetting("telegram_api_id");
    const apiHash = await storage.getSetting("telegram_api_hash");

    if (!apiIdStr || !apiHash) {
      return res.status(400).json({ message: "Telegram API credentials not configured" });
    }

    const result = await loginTelegram(parseInt(apiIdStr), apiHash, phoneNumber, code, password);
    if (result.success) {
      res.json({ success: true });
    } else {
      res.status(400).json({ message: result.error });
    }
  });

  // Telegram: Disconnect
  app.post("/api/bot/telegram/disconnect", requireAdmin, async (_req, res) => {
    await disconnectTelegram();
    res.json({ success: true });
  });

  // Telegram: Start/stop listening
  app.post("/api/bot/telegram/listen", requireAdmin, writeLimiter, async (req, res) => {
    const { groups, action } = req.body;

    if (action === "stop") {
      stopListening();
      return res.json({ success: true, listening: false });
    }

    if (!groups || !Array.isArray(groups) || groups.length === 0) {
      return res.status(400).json({ message: "At least one group is required" });
    }

    const result = await startListening(groups as WatchedGroup[]);
    if (result.success) {
      res.json({ success: true, listening: true });
    } else {
      res.status(400).json({ message: result.error });
    }
  });

  // Telegram: Get status
  app.get("/api/bot/status", requireAdmin, async (_req, res) => {
    res.json(getTelegramStatus());
  });

  // ─── Auto Tasks API ───────────────────────────────────────
  app.get("/api/bot/logs", requireAdmin, (_req, res) => {
    res.json(getBotLogs());
  });

  app.get("/api/bot/tasks", requireAdmin, async (req, res) => {
    const limit = parseInt(req.query.limit as string) || 100;
    const tasks = await storage.getAutoTasks(limit);
    res.json(tasks);
  });

  app.post("/api/bot/tasks/:id/retry", requireAdmin, writeLimiter, async (req, res) => {
    const task = await storage.retryAutoTask(Number(req.params.id));
    if (!task) return res.status(404).json({ message: "Task not found" });
    res.json(task);
  });

  app.delete("/api/bot/tasks/:id", requireAdmin, async (req, res) => {
    await storage.deleteAutoTask(Number(req.params.id));
    res.status(204).send();
  });

  // ─── Google Drive API ─────────────────────────────────────
  app.get("/api/drive/status", requireAdmin, async (_req, res) => {
    try {
      const ready = await isDriveReady();
      let storageInfo = null;
      if (ready) {
        const raw = await getDriveStorageInfo();
        const dbUsedBytes = await storage.getDriveStorageUsed();

        if (raw) {
          const actualUsed = raw.used > 0 ? raw.used : dbUsedBytes;

          storageInfo = {
            usedBytes: actualUsed,
            totalBytes: raw.limit,
            percentage: raw.limit > 0 ? (actualUsed / raw.limit) * 100 : 0,
            fileCount: raw.fileCount,
          };
        }
      }
      res.json({ ready, storage: storageInfo });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Drive credentials status (OAuth2)
  app.get("/api/settings/drive-credentials", requireAdmin, async (_req, res) => {
    try {
      const clientId = await storage.getSetting("google_drive_client_id");
      const clientSecret = await storage.getSetting("google_drive_client_secret");
      const refreshToken = await storage.getSetting("google_drive_refresh_token");
      const folderId = await storage.getSetting("google_drive_folder_id");
      res.json({
        isConfigured: !!(clientId && clientSecret && refreshToken && folderId),
        hasClientId: !!clientId,
        hasClientSecret: !!clientSecret,
        hasRefreshToken: !!refreshToken,
        folderId: folderId || "",
        clientId: clientId || "",
      });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Save OAuth2 Client ID, Secret, and Folder ID
  app.post("/api/settings/drive-credentials", requireAdmin, writeLimiter, async (req, res) => {
    try {
      const { clientId, clientSecret, folderId } = req.body;
      if (!clientId) return res.status(400).json({ message: "Client ID bắt buộc" });
      if (!folderId) return res.status(400).json({ message: "Folder ID bắt buộc" });

      await storage.setSetting("google_drive_client_id", clientId.trim());
      // Only update secret if it's not the "keep existing" sentinel
      if (clientSecret && clientSecret !== "KEEP_EXISTING") {
        await storage.setSetting("google_drive_client_secret", encryptString(clientSecret.trim()));
      }
      await storage.setSetting("google_drive_folder_id", folderId.trim());
      resetDriveClient();

      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Generate Google OAuth2 authorization URL
  app.post("/api/drive/auth-url", requireAdmin, async (req, res) => {
    try {
      const clientId = await storage.getSetting("google_drive_client_id");
      const encryptedSecret = await storage.getSetting("google_drive_client_secret");
      if (!clientId || !encryptedSecret) {
        return res.status(400).json({ message: "Hãy lưu Client ID và Client Secret trước" });
      }
      const clientSecret = (await import("./crypto")).decryptString(encryptedSecret);
      // Use the origin from the request to build redirect URI
      const origin = `${req.protocol}://${req.get("host")}`;
      const redirectUri = `${origin}/api/drive/auth-callback`;
      const url = getGoogleAuthUrl(clientId, clientSecret, redirectUri);
      res.json({ url });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // OAuth2 callback - exchanges code for refresh token
  app.get("/api/drive/auth-callback", async (req, res) => {
    try {
      const code = req.query.code as string;
      if (!code) {
        return res.status(400).send("Missing authorization code");
      }
      const clientId = await storage.getSetting("google_drive_client_id");
      const encryptedSecret = await storage.getSetting("google_drive_client_secret");
      if (!clientId || !encryptedSecret) {
        return res.status(400).send("Client credentials not configured");
      }
      const clientSecret = (await import("./crypto")).decryptString(encryptedSecret);
      const origin = `${req.protocol}://${req.get("host")}`;
      const redirectUri = `${origin}/api/drive/auth-callback`;
      const refreshToken = await exchangeAuthCode(code, clientId, clientSecret, redirectUri);

      // Encrypt and save the refresh token
      await storage.setSetting("google_drive_refresh_token", encryptString(refreshToken));
      resetDriveClient();

      // Redirect back to admin page with success message
      res.send(`<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>Xác thực thành công</title>
<style>body{background:#0a0f1a;color:#e2e8f0;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}.card{background:rgba(30,41,59,.6);border:1px solid rgba(16,185,129,.3);border-radius:20px;padding:3rem;text-align:center;max-width:480px;box-shadow:0 20px 50px rgba(0,0,0,.4)}.icon{width:64px;height:64px;background:rgba(16,185,129,.15);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 1.5rem}h1{font-size:1.5rem;font-weight:700;margin-bottom:.75rem;color:#10b981}p{color:#94a3b8;line-height:1.6;margin-bottom:1.5rem}.btn{display:inline-block;background:linear-gradient(135deg,#10b981,#059669);color:#fff;padding:.75rem 2rem;border-radius:12px;text-decoration:none;font-weight:600;transition:transform .2s}.btn:hover{transform:scale(1.05)}</style></head>
<body><div class="card"><div class="icon"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg></div><h1>Xác thực Google Drive thành công!</h1><p>Tài khoản Google của bạn đã được kết nối. Bạn có thể đóng tab này và quay lại trang Admin.</p><a href="/admin" class="btn">Quay lại Admin</a></div></body></html>`);
    } catch (e: any) {
      res.status(500).send(`<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>Lỗi xác thực</title>
<style>body{background:#0a0f1a;color:#e2e8f0;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}.card{background:rgba(30,41,59,.6);border:1px solid rgba(239,68,68,.3);border-radius:20px;padding:3rem;text-align:center;max-width:480px}h1{color:#ef4444;font-size:1.5rem;margin-bottom:1rem}p{color:#94a3b8;line-height:1.6}.err{background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.2);border-radius:8px;padding:1rem;margin-top:1rem;font-family:monospace;font-size:.8rem;color:#fca5a5;word-break:break-all}</style></head>
<body><div class="card"><h1>Lỗi xác thực Google Drive</h1><p>Không thể hoàn tất quá trình xác thực.</p><div class="err">${e.message}</div></div></body></html>`);
    }
  });

  // Disconnect / remove Google Drive OAuth2 credentials
  app.post("/api/drive/disconnect", requireAdmin, writeLimiter, async (_req, res) => {
    try {
      await storage.setSetting("google_drive_client_id", "");
      await storage.setSetting("google_drive_client_secret", "");
      await storage.setSetting("google_drive_refresh_token", "");
      await storage.setSetting("google_drive_folder_id", "");
      resetDriveClient();
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  app.get("/api/drive/files", requireAdmin, async (_req, res) => {
    try {
      const files = await storage.getDriveFiles();
      res.json(files);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  app.post("/api/drive/cleanup-now", requireAdmin, writeLimiter, async (_req, res) => {
    try {
      const result = await runCleanup();
      res.json(result);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  app.get("/api/drive/file/:id", async (req, res) => {
    try {
      const file = await storage.getDriveFile(Number(req.params.id));
      if (!file) return res.status(404).json({ message: "Drive file not found" });
      res.json({
        id: file.id,
        fileName: file.fileName,
        fileSize: file.fileSize,
        status: file.status,
        errorMessage: file.errorMessage,
        downloadCount: file.downloadCount,
        lastDownloadedAt: file.lastDownloadedAt,
      });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  app.post("/api/drive/restore/:id", async (req, res) => {
    try {
      const fileId = Number(req.params.id);
      const file = await storage.getDriveFile(fileId);
      if (!file) return res.status(404).json({ message: "Drive file not found" });

      if (file.status === "expired" || file.status === "failed") {
        restoreDriveFile(fileId).catch(err => {
          logger.error("Background file restoration error", { fileId, error: err.message });
        });
      }
      res.json({ success: true, status: "restoring" });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  app.get("/api/drive/download/:id", async (req, res) => {
    try {
      const fileId = Number(req.params.id);
      const file = await storage.getDriveFile(fileId);
      if (!file) return res.status(404).send("File not found");

      if (file.status === "ready" && file.driveLink) {
        await storage.incrementDownloadCount(fileId);
        return res.redirect(file.driveLink);
      }

      // If file is not ready, start restoration if needed
      if (file.status === "expired" || file.status === "failed") {
        restoreDriveFile(fileId).catch(err => {
          logger.error("Background download-triggered file restoration error", { fileId, error: err.message });
        });
      }

      // Return a beautiful glassmorphic loader page that refreshes
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(`
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="refresh" content="5">
  <title>Khôi phục file từ Telegram | PvZ Fusion Dex</title>
  <style>
    body {
      background: #090d16;
      color: #e2e8f0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      justify-content: center;
      align-items: center;
      height: 100vh;
      margin: 0;
      overflow: hidden;
    }
    .card {
      background: rgba(30, 41, 59, 0.4);
      border: 1px solid rgba(255, 255, 255, 0.08);
      backdrop-filter: blur(16px);
      padding: 2.5rem;
      border-radius: 24px;
      text-align: center;
      max-width: 480px;
      width: 90%;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.05);
    }
    .spinner {
      width: 50px;
      height: 50px;
      border: 4px solid rgba(16, 185, 129, 0.1);
      border-top: 4px solid #10b981;
      border-radius: 50%;
      animation: spin 1s linear infinite;
      margin: 0 auto 1.5rem auto;
      box-shadow: 0 0 15px rgba(16, 185, 129, 0.4);
    }
    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
    h1 {
      font-size: 1.5rem;
      font-weight: 700;
      margin-bottom: 0.75rem;
      color: #ffffff;
      text-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
    }
    p {
      color: #94a3b8;
      font-size: 0.95rem;
      line-height: 1.6;
      margin-bottom: 1.5rem;
    }
    .badge {
      background: rgba(16, 185, 129, 0.15);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.25);
      padding: 0.4rem 1rem;
      border-radius: 9999px;
      font-size: 0.8rem;
      font-weight: 600;
      display: inline-block;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="spinner"></div>
    <div class="badge">Đang khôi phục</div>
    <h1 style="margin-top: 1rem;">Đang tải lại file từ Telegram...</h1>
    <p>File này đã tạm ẩn để làm trống bộ nhớ Google Drive. Hệ thống đang tự động khôi phục lại từ Telegram. Vui lòng giữ nguyên cửa sổ này, file sẽ tự động tải về sau vài giây...</p>
    <div style="font-size: 0.8rem; color: #64748b;">Trang tự động reload sau mỗi 5 giây</div>
  </div>
</body>
</html>
      `);
    } catch (e: any) {
      res.status(500).send("Internal Server Error: " + e.message);
    }
  });

  // ─── Settings ─────────────────────────────────────────────
  app.get("/api/settings/maintenance", async (req, res) => {
    const value = await storage.getSetting("maintenance");
    res.json({ enabled: value === "true" });
  });

  app.post("/api/settings/maintenance", requireAdmin, writeLimiter, async (req, res) => {
    const { enabled } = req.body;
    await storage.setSetting("maintenance", enabled ? "true" : "false");
    cache.invalidate("maintenance");
    res.json({ success: true });
  });

  // Servers (for maintenance page)
  app.get("/api/settings/servers", async (_req, res) => {
    const raw = await storage.getSetting("servers");
    res.json(raw ? JSON.parse(raw) : []);
  });

  app.post("/api/settings/servers", requireAdmin, writeLimiter, async (req, res) => {
    const { name, url } = req.body;
    if (!name || !url) return res.status(400).json({ message: "name and url are required" });
    const raw = await storage.getSetting("servers");
    const servers: { id: string; name: string; url: string }[] = raw ? JSON.parse(raw) : [];
    const newServer = { id: Date.now().toString(), name: sanitizeString(name, 100), url: sanitizeString(url, 500) };
    servers.push(newServer);
    await storage.setSetting("servers", JSON.stringify(servers));
    res.status(201).json(newServer);
  });

  app.delete("/api/settings/servers/:id", requireAdmin, async (req, res) => {
    const raw = await storage.getSetting("servers");
    const servers: { id: string; name: string; url: string }[] = raw ? JSON.parse(raw) : [];
    const filtered = servers.filter((s) => s.id !== req.params.id);
    await storage.setSetting("servers", JSON.stringify(filtered));
    res.status(204).send();
  });

  // Ban Contact Info setting
  app.get("/api/settings/ban_contact_info", async (_req, res) => {
    const value = await storage.getSetting("ban_contact_info") ?? "";
    res.json({ value });
  });

  app.post("/api/settings/ban_contact_info", requireAdmin, writeLimiter, async (req, res) => {
    const { value } = req.body;
    await storage.setSetting("ban_contact_info", value ?? "");
    res.json({ success: true });
  });

  // ─── Categories API (cached) ──────────────────────────────
  app.get("/api/categories", async (_req, res) => {
    const cached = cache.get<any[]>(CacheKeys.categories);
    if (cached) return res.json(cached);

    const categories = await storage.getCategories();
    cache.set(CacheKeys.categories, categories, CacheTTL.STATIC);
    res.json(categories);
  });

  // ─── Contributions API ────────────────────────────────────
  app.post("/api/contributions", requireAuth, writeLimiter, async (req, res) => {
    try {
      const data = insertContributionSchema.parse(sanitizeObject(req.body));
      const contribution = await storage.createContribution({ ...data, userId: (req.user as any).id });
      res.status(201).json(contribution);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });

  app.get("/api/contributions", requireAuth, async (req, res) => {
    if ((req.user as any).role === "ADMIN") {
      const all = await storage.getContributions();
      res.json(all);
    } else {
      const userContribs = await storage.getUserContributions((req.user as any).id);
      res.json(userContribs);
    }
  });

  app.patch("/api/contributions/:id/status", requireAdmin, writeLimiter, async (req, res) => {
    const id = parseInt(req.params.id as string);
    const { status, adminNotes } = req.body;
    if (!["PENDING", "APPROVED", "REJECTED"].includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }
    const updated = await storage.updateContributionStatus(id, status, sanitizeString(adminNotes, 2000));
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });

  // ─── Comments API (requires auth now) ─────────────────────
  app.get("/api/comments/:type/:id", async (req, res) => {
    const type = req.params.type as string;
    const id = req.params.id as string;
    if (!["MOD", "FUSION"].includes(type)) {
      return res.status(400).json({ message: "Invalid entity type" });
    }
    const comments = await storage.getComments(type, parseInt(id));
    res.json(comments);
  });

  app.post("/api/comments", requireAuth, writeLimiter, async (req, res) => {
    try {
      const sanitized = sanitizeObject(req.body);
      const data = insertCommentSchema.parse(sanitized);
      const comment = await storage.createComment(data);
      res.status(201).json(comment);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });

  app.post("/api/categories", requireAdmin, writeLimiter, async (req, res) => {
    const cat = await storage.createCategory(sanitizeObject(req.body));
    cache.invalidate("categories");
    res.json(cat);
  });

  app.patch("/api/categories/:id", requireAdmin, writeLimiter, async (req, res) => {
    const updated = await storage.updateCategory(Number(req.params.id), sanitizeObject(req.body));
    if (!updated) return res.status(404).json({ message: "Category not found" });
    cache.invalidate("categories");
    res.json(updated);
  });

  app.delete("/api/categories/:id", requireAdmin, async (req, res) => {
    await storage.deleteCategory(Number(req.params.id));
    cache.invalidate("categories");
    res.status(204).send();
  });

  // Category Items
  app.get("/api/categories/:id/items", async (req, res) => {
    const catId = Number(req.params.id);
    const cacheKey = CacheKeys.categoryItems(catId);
    const cached = cache.get<any[]>(cacheKey);
    if (cached) return res.json(cached);

    const items = await storage.getCategoryItems(catId);
    cache.set(cacheKey, items, CacheTTL.STATIC);
    res.json(items);
  });

  app.post("/api/categories/:id/items", requireAdmin, writeLimiter, async (req, res) => {
    const item = await storage.createCategoryItem(sanitizeObject({ ...req.body, categoryId: Number(req.params.id) }));
    cache.invalidate("categories");
    res.status(201).json(item);
  });

  app.patch("/api/categories/:id/items/:itemId", requireAdmin, writeLimiter, async (req, res) => {
    const updated = await storage.updateCategoryItem(Number(req.params.itemId), sanitizeObject(req.body));
    if (!updated) return res.status(404).json({ message: "Item not found" });
    cache.invalidate("categories");
    res.json(updated);
  });

  app.delete("/api/categories/:id/items/:itemId", requireAdmin, async (req, res) => {
    await storage.deleteCategoryItem(Number(req.params.itemId));
    cache.invalidate("categories");
    res.status(204).send();
  });

  // ─── Upload single file ────────────────────────────────────
  app.post(
    "/api/upload",
    requireAdmin,
    uploadLimiter,
    upload.single("file"),
    async (req, res) => {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      try {
        const filePath = req.file.path;
        // Upload to Drive
        const stream = fs.createReadStream(filePath);
        let url;
        try {
          url = await uploadImageToDrive(stream, req.file.filename, req.file.mimetype);
          // Delete temp file from server if drive upload succeeded
          try { fs.unlinkSync(filePath); } catch (e) {}
        } catch (driveErr: any) {
          url = `/api/uploads/${req.file.filename}`;
          logger.warn("Google Drive upload failed, falling back to local storage", { 
            filename: req.file.filename,
            error: driveErr.message 
          });
        }

        logger.info("File uploaded successfully", {
          userId: (req.user as any)?.id,
          mimeType: req.file.mimetype,
          size: req.file.size,
          filename: req.file.filename,
          url,
        });

        res.status(201).json({ url });
      } catch (err: any) {
        logger.error("Upload failed", { error: err.message });
        // Clean up temp file on failure
        if (req.file) {
          try { fs.unlinkSync(req.file.path); } catch (e) {}
        }
        res.status(500).json({ message: "Lỗi tải ảnh: " + err.message });
      }
    },
  );

  // ─── Proxy external images (Bilibili) ─────────────────────
  app.get("/api/proxy-image", async (req, res) => {
    const targetUrl = req.query.url as string;
    if (!targetUrl) return res.status(400).send("Missing url parameter");
    
    try {
      const response = await fetch(targetUrl, {
        headers: {
          "Referer": "https://www.bilibili.com/",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
      });
      
      if (!response.ok) {
        return res.status(response.status).send(`Failed to fetch image: ${response.statusText}`);
      }
      
      const contentType = response.headers.get("content-type") || "image/jpeg";
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=31536000"); // Cache for 1 year
      
      if (response.body) {
        const reader = response.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(value);
        }
        res.end();
      } else {
        res.end();
      }
    } catch (err: any) {
      logger.error("Image proxy failed", { error: err.message, url: targetUrl });
      res.status(500).send("Failed to proxy image");
    }
  });

  // ─── Upload multiple (up to 10 images) ────────────────────
  app.post(
    "/api/upload-multiple",
    requireAdmin,
    uploadLimiter,
    upload.array("files", 10),
    async (req, res) => {
      const files = req.files as Express.Multer.File[];
      if (!files || files.length === 0) {
        return res.status(400).json({ message: "Không có file nào được upload" });
      }

      try {
        const urls: string[] = [];
        
        for (const file of files) {
          const filePath = file.path;
          const stream = fs.createReadStream(filePath);
          try {
            const url = await uploadImageToDrive(stream, file.filename, file.mimetype);
            urls.push(url);
            try { fs.unlinkSync(filePath); } catch (e) {}
          } catch (driveErr: any) {
            urls.push(`/api/uploads/${file.filename}`);
            logger.warn("Google Drive upload failed, falling back to local storage", { 
              filename: file.filename,
              error: driveErr.message 
            });
          }
        }

        logger.info(`${files.length} files uploaded successfully`, {
          userId: (req.user as any)?.id,
          count: files.length,
          filenames: files.map(f => f.filename),
        });

        res.status(201).json({ urls });
      } catch (err: any) {
        logger.error("Multiple upload failed", { error: err.message });
        // Clean up remaining temp files on failure
        for (const file of files) {
          try { fs.unlinkSync(file.path); } catch (e) {}
        }
        res.status(500).json({ message: "Lỗi tải ảnh: " + err.message });
      }
    },
  );

  // ─── Multer error handler ─────────────────────────────────
  app.use((err: any, _req: any, res: any, next: any) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ message: "File quá lớn. Tối đa 10MB mỗi file." });
      }
      if (err.code === "LIMIT_FILE_COUNT") {
        return res.status(400).json({ message: "Quá nhiều file. Tối đa 10 file." });
      }
      if (err.code === "LIMIT_UNEXPECTED_FILE") {
        return res.status(400).json({ message: "Field upload không hợp lệ." });
      }
      return res.status(400).json({ message: `Upload error: ${err.message}` });
    }
    if (err && err.message && err.message.includes("not allowed")) {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  });

  // ─── WebSocket for real-time online count ─────────────────
  const activeSessions = new Map<string, number>();
  const wss = new WebSocketServer({ server: httpServer, path: "/ws/online" });
  setWSS(wss); // Connect broadcast module

  function getOnlineCount(): number {
    const now = Date.now();
    activeSessions.forEach((time, key) => {
      if (now - time > 30000) {
        activeSessions.delete(key);
      }
    });
    return Math.max(1, activeSessions.size);
  }

  function broadcastOnlineCount() {
    const count = getOnlineCount();
    const message = JSON.stringify({ type: "online_count", count });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  wss.on("connection", (ws) => {
    let sessionId: string | null = null;
    let lastMessageTime = 0;

    ws.on("message", (raw) => {
      const now = Date.now();
      // Rate limit: max 1 message per second per connection
      if (now - lastMessageTime < 1000) return;
      lastMessageTime = now;

      try {
        const data = JSON.parse(raw.toString());
        if (data.type === "ping" && data.id) {
          sessionId = sanitizeString(data.id, 64);
          const prevCount = getOnlineCount();
          activeSessions.set(sessionId, Date.now());
          const newCount = getOnlineCount();
          if (newCount !== prevCount) {
            broadcastOnlineCount();
          } else {
            // Just reply to this client with current count
            ws.send(JSON.stringify({ type: "online_count", count: newCount }));
          }
        }
      } catch { }
    });

    ws.on("close", () => {
      if (sessionId) {
        activeSessions.delete(sessionId);
        broadcastOnlineCount();
      }
    });
  });

  // Keep the HTTP fallback endpoint for compatibility
  app.post("/api/online/ping", (req, res) => {
    const { id } = req.body;
    if (id && typeof id === "string") {
      activeSessions.set(sanitizeString(id, 64), Date.now());
    }
    res.json({ count: getOnlineCount() });
  });

  await seedDatabase();

  // ─── Mods API (cached) ────────────────────────────────────
  app.get(api.mods.list.path, async (req, res) => {
    const page = req.query.page ? parseInt(req.query.page as string, 10) : undefined;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;

    if (page && limit) {
      const cacheKey = `mods:list:p${page}:l${limit}`;
      const result = await cache.getOrSet(cacheKey, CacheTTL.STATIC, () => storage.getMods(page, limit));
      res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
      return res.json(result);
    }

    const data = await cache.getOrSet(CacheKeys.modsList, CacheTTL.STATIC, async () => {
      const result = await storage.getMods();
      return result.data;
    });
    res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(data);
  });

  app.get(api.mods.get.path, async (req, res) => {
    const id = Number(req.params.id);
    const cacheKey = CacheKeys.mod(id);
    const row = await cache.getOrSet(cacheKey, CacheTTL.ITEM, () => storage.getMod(id));
    if (!row) return res.status(404).json({ message: "Mod not found" });
    res.set("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
    // Force HTTPS on image URLs to prevent mixed content warnings
    res.json({ ...row, imageUrl: forceHttpsUrl(row.imageUrl) });
  });

  app.post(api.mods.create.path, requireAdmin, writeLimiter, async (req, res) => {
    try {
      const input = api.mods.create.input.parse(sanitizeObject(req.body));
      const created = await storage.createMod(input);
      cache.invalidate("mods");
      cache.invalidate("search");
      cache.invalidate("notifications");
      broadcastNewContent("mod", created.id, created.title, created.imageUrl ?? undefined);
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      throw err;
    }
  });

  app.put(api.mods.update.path, requireAdmin, writeLimiter, async (req, res) => {
    try {
      const input = api.mods.update.input.parse(sanitizeObject(req.body));
      const updated = await storage.updateMod(Number(req.params.id), input);
      if (!updated) return res.status(404).json({ message: "Mod not found" });
      cache.invalidate("mods");
      cache.invalidate("search");
      broadcastContentChange("mod", "update", updated.id, updated.title);
      res.json(updated);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      return res.status(404).json({ message: "Mod not found" });
    }
  });

  app.delete(api.mods.delete.path, requireAdmin, async (req, res) => {
    await storage.deleteMod(Number(req.params.id));
    cache.invalidate("mods");
    cache.invalidate("search");
    cache.invalidate("notifications");
    broadcastContentChange("mod", "delete", Number(req.params.id), "");
    res.status(204).send();
  });

  // ─── Fusions API (cached) ────────────────────────────────
  app.get(api.fusions.list.path, async (req, res) => {
    const page = req.query.page ? parseInt(req.query.page as string, 10) : undefined;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;

    if (page && limit) {
      const cacheKey = `fusions:list:p${page}:l${limit}`;
      const result = await cache.getOrSet(cacheKey, CacheTTL.STATIC, () => storage.getFusions(page, limit));
      res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
      return res.json(result);
    }

    const data = await cache.getOrSet(CacheKeys.fusionsList, CacheTTL.STATIC, async () => {
      const result = await storage.getFusions();
      return result.data;
    });
    res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(data);
  });

  app.get(api.fusions.get.path, async (req, res) => {
    const id = Number(req.params.id);
    const cacheKey = CacheKeys.fusion(id);
    const row = await cache.getOrSet(cacheKey, CacheTTL.ITEM, () => storage.getFusion(id));
    if (!row) return res.status(404).json({ message: "Fusion not found" });
    res.set("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
    // Force HTTPS on image URLs to prevent mixed content warnings
    res.json({ ...row, imageUrl: forceHttpsUrl(row.imageUrl) });
  });

  app.post(api.fusions.create.path, requireAdmin, writeLimiter, async (req, res) => {
    try {
      const input = api.fusions.create.input.parse(sanitizeObject(req.body));
      const created = await storage.createFusion(input);
      cache.invalidate("fusions");
      cache.invalidate("search");
      cache.invalidate("notifications");
      broadcastNewContent("fusion", created.id, created.name, created.imageUrl ?? undefined);
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      throw err;
    }
  });

  app.put(api.fusions.update.path, requireAdmin, writeLimiter, async (req, res) => {
    try {
      const input = api.fusions.update.input.parse(sanitizeObject(req.body));
      const updated = await storage.updateFusion(Number(req.params.id), input);
      if (!updated)
        return res.status(404).json({ message: "Fusion not found" });
      cache.invalidate("fusions");
      cache.invalidate("search");
      res.json(updated);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      return res.status(404).json({ message: "Fusion not found" });
    }
  });

  app.delete(api.fusions.delete.path, requireAdmin, async (req, res) => {
    await storage.deleteFusion(Number(req.params.id));
    cache.invalidate("fusions");
    cache.invalidate("search");
    cache.invalidate("notifications");
    broadcastContentChange("fusion", "delete", Number(req.params.id), "");
    res.status(204).send();
  });

  // ─── Videos API (cached) ─────────────────────────────────
  app.get(api.videos.list.path, async (_req, res) => {
    const cached = cache.get<any[]>(CacheKeys.videosList);
    if (cached) return res.json(cached);

    const rows = await storage.getVideos();
    cache.set(CacheKeys.videosList, rows, CacheTTL.STATIC);
    res.json(rows);
  });

  app.post(api.videos.create.path, requireAdmin, writeLimiter, async (req, res) => {
    try {
      const input = api.videos.create.input.parse(sanitizeObject(req.body));
      const created = await storage.createVideo(input);
      cache.invalidate("videos");
      cache.invalidate("search");
      broadcastNewContent("video", created.id, created.title, created.thumbnailUrl ?? undefined);
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      throw err;
    }
  });

  app.put(api.videos.update.path, requireAdmin, writeLimiter, async (req, res) => {
    try {
      const input = api.videos.update.input.parse(sanitizeObject(req.body));
      const updated = await storage.updateVideo(Number(req.params.id), input);
      if (!updated)
        return res.status(404).json({ message: "Video not found" });
      cache.invalidate("videos");
      cache.invalidate("search");
      res.json(updated);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      return res.status(404).json({ message: "Video not found" });
    }
  });

  app.delete(api.videos.delete.path, requireAdmin, async (req, res) => {
    await storage.deleteVideo(Number(req.params.id));
    cache.invalidate("videos");
    cache.invalidate("search");
    broadcastContentChange("video", "delete", Number(req.params.id), "");
    res.status(204).send();
  });

  // ─── Channel Monitor Routes ────────────────────────────────────────

  app.get("/api/channel-monitor/config", requireAdmin, async (_req, res) => {
    const enabled = (await storage.getSetting("channel_monitor_enabled")) === "true";
    const channelUrlsStr = (await storage.getSetting("channel_monitor_urls")) || "[]";
    let channelUrls: string[] = [];
    try {
      channelUrls = JSON.parse(channelUrlsStr);
    } catch { }
    const lastCheckedAt = (await storage.getSetting("channel_monitor_last_checked_at")) || null;
    res.json({ enabled, channelUrls, lastCheckedAt });
  });

  app.post("/api/channel-monitor/config", requireAdmin, writeLimiter, async (req, res) => {
    const { enabled, channelUrls } = req.body;
    if (typeof enabled !== "undefined") {
      await storage.setSetting("channel_monitor_enabled", enabled ? "true" : "false");
    }
    if (Array.isArray(channelUrls)) {
      await storage.setSetting("channel_monitor_urls", JSON.stringify(channelUrls));
    }
    res.json({ success: true });
  });

  app.post("/api/channel-monitor/run-now", requireAdmin, async (_req, res) => {
    // Run in background, respond immediately
    res.json({ success: true, message: "Đang chạy kiểm tra kênh..." });
    runChannelMonitor().catch(err => {
      logger.error("Manual channel monitor run failed", { error: err.message });
    });
  });

  app.post("/api/channel-monitor/analyze-latest", requireAdmin, async (req, res) => {
    const { channelUrl } = req.body;
    if (!channelUrl || typeof channelUrl !== "string") {
      return res.status(400).json({ error: "channelUrl is required" });
    }
    // Run in background, respond immediately
    res.json({ success: true, message: "Đang phân tích video mới nhất..." });
    analyzeLatestVideo(channelUrl).catch(err => {
      logger.error("Manual analyze latest failed", { error: err.message });
    });
  });

  app.post("/api/channel-monitor/analyze-specific", requireAdmin, async (req, res) => {
    const { videoUrl } = req.body;
    if (!videoUrl || typeof videoUrl !== "string") {
      return res.status(400).json({ error: "videoUrl is required" });
    }
    // Run in background, respond immediately
    res.json({ success: true, message: "Đang phân tích video..." });
    analyzeSpecificVideo(videoUrl).catch(err => {
      logger.error("Manual analyze specific failed", { error: err.message });
    });
  });

  app.get("/api/channel-monitor/logs", requireAdmin, async (_req, res) => {
    res.json(getMonitorLogs());
  });

  // ─── Bulk update fusion ingredient images ───
  app.post("/api/admin/fusions/update-images", requireAdmin, async (_req, res) => {
    res.json({ success: true, message: "Đang tìm ảnh nguyên liệu cho tất cả fusions... Xem logs để theo dõi." });
    bulkUpdateFusionImages().catch(err => {
      logger.error("Bulk update fusion images failed", { error: err.message });
    });
  });

  // ─── Image Proxy (bypass hotlink protection for Fandom Wiki images) ───
  app.get("/api/img-proxy", async (req, res) => {
    const url = req.query.url as string;
    if (!url || (!url.startsWith("https://static.wikia.nocookie.net") && !url.startsWith("https://plantsvszombies.fandom.com"))) {
      return res.status(400).json({ error: "Invalid URL" });
    }
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) return res.status(response.status).end();
      const contentType = response.headers.get("content-type") || "image/png";
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=604800"); // cache 7 days
      const buffer = await response.arrayBuffer();
      res.end(Buffer.from(buffer));
    } catch {
      res.status(500).end();
    }
  });

  // ─── IP Bans Management ───
  app.get("/api/admin/banned-ips", requireAdmin, async (req, res) => {
    try {
      const bannedIps = await storage.getBannedIps();
      res.json(bannedIps);
    } catch (err) {
      logger.error(`Error fetching banned IPs: ${err}`);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/admin/unban-ip", requireAdmin, async (req, res) => {
    try {
      const { ip } = req.body;
      if (!ip) return res.status(400).json({ message: "Thiếu địa chỉ IP." });
      
      await storage.unbanIp(ip);
      unbanIpFromCache(ip);
      
      logger.admin(`Admin ${req.user!.email} unbanned IP: ${ip}`);
      res.json({ message: `Đã gỡ ban cho IP ${ip}` });
    } catch (err) {
      logger.error(`Error unbanning IP: ${err}`);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/admin/unban-all", requireAdmin, async (req, res) => {
    try {
      await storage.unbanAllIps();
      unbanAllIpsFromCache();
      res.json({ message: "Đã gỡ ban cho tất cả IP." });
    } catch (err) {
      logger.error(`Error unbanning all IPs: ${err}`);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  return httpServer;
}
