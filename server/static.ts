import express, { type Express } from "express";
import fs from "fs";
import path from "path";
import { storage } from "./storage";

import { injectSEO } from "./seo-injector";

export function serveStatic(app: Express) {
  const distPath = path.resolve(__dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  // Serve static files with 1-year cache (Vite hashes filenames so it's safe)
  app.use(express.static(distPath, { maxAge: "1y" }));


  // fall through to index.html if the file doesn't exist
  app.use("/{*path}", async (req, res) => {
    try {
      let html = fs.readFileSync(path.resolve(distPath, "index.html"), "utf-8");
      
      const requestPath = req.originalUrl.split('?')[0];
      const protocol = req.headers["x-forwarded-proto"] || req.protocol;
      const baseUrl = `${protocol}://${req.get("host")}`;

      if (requestPath.startsWith("/mods/")) {
        const id = parseInt(requestPath.split("/")[2]);
        if (!isNaN(id)) {
          const mod = await storage.getMod(id);
          if (mod) {
            html = injectSEO(html, mod.title, mod.description, mod.imageUrl, baseUrl, requestPath, 'mod');
          }
        }
      } else if (requestPath.startsWith("/dex/")) {
        const id = parseInt(requestPath.split("/")[2]);
        if (!isNaN(id)) {
          const fusion = await storage.getFusion(id);
          if (fusion) {
            html = injectSEO(html, fusion.name, fusion.ability, fusion.imageUrl, baseUrl, requestPath, 'fusion');
          }
        }
      }

      res.send(html);
    } catch (e) {
      res.sendFile(path.resolve(distPath, "index.html"));
    }
  });
}
