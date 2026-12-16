import { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import path from "path";

/** Mode développement : l'application web est servie par Vite, avec rechargement à chaud. */
export async function setupVite(app: Express, server: Server) {
  // Imports dynamiques : Vite n'est jamais chargé en production
  const { createServer } = await import("vite");
  const { default: viteConfig } = await import("../../vite.config");

  const vite = await createServer({
    ...viteConfig,
    configFile: false,
    server: { middlewareMode: true, hmr: { server }, allowedHosts: true },
    appType: "custom",
  });
  app.use(vite.middlewares);

  app.use("*", async (req, res, next) => {
    try {
      const template = await fs.promises.readFile(
        path.resolve(import.meta.dirname, "../..", "client", "index.html"),
        "utf-8",
      );
      const page = await vite.transformIndexHtml(req.originalUrl, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (error) {
      vite.ssrFixStacktrace(error as Error);
      next(error);
    }
  });
}
