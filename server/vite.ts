import { type Express } from "express";
import { createServer as createViteServer, createLogger } from "vite";
import { type Server } from "http";
import viteConfig from "../vite.config";
import fs from "fs";
import path from "path";
import { nanoid } from "nanoid";

import { storage } from "./storage";
import { injectSEO } from "./seo-injector";

const viteLogger = createLogger();

export async function setupVite(server: Server, app: Express) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server, path: "/vite-hmr" },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      },
    },
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);

  app.use("/{*path}", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "..",
        "client",
        "index.html",
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      
      // Inject SEO based on route
      const requestPath = req.originalUrl.split('?')[0];
      const protocol = req.headers["x-forwarded-proto"] || req.protocol;
      const baseUrl = `${protocol}://${req.get("host")}`;

      if (requestPath.startsWith("/mods/")) {
        const id = parseInt(requestPath.split("/")[2]);
        if (!isNaN(id)) {
          const mod = await storage.getMod(id);
          if (mod) template = injectSEO(template, mod.title, mod.description, mod.imageUrl, baseUrl, requestPath, 'mod');
        }
      } else if (requestPath.startsWith("/dex/")) {
        const id = parseInt(requestPath.split("/")[2]);
        if (!isNaN(id)) {
          const fusion = await storage.getFusion(id);
          if (fusion) template = injectSEO(template, fusion.name, fusion.ability, fusion.imageUrl, baseUrl, requestPath, 'fusion');
        }
      }

      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`,
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}
