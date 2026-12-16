import express, { type Express } from "express";
import fs from "fs";
import path from "path";

/** Sert l'application web compilée (dist/public) en production. */
export function serveStatic(app: Express) {
  // Compilé : les fichiers sont à côté de index.js. Lancé avec tsx : dans ../../dist/public.
  const distPath = fs.existsSync(path.resolve(import.meta.dirname, "public"))
    ? path.resolve(import.meta.dirname, "public")
    : path.resolve(import.meta.dirname, "../..", "dist", "public");

  if (!fs.existsSync(distPath)) {
    console.error(`Application web introuvable dans ${distPath}\n   Lancez d'abord « pnpm build ».`);
    process.exit(1);
  }

  const noCache = (res: express.Response) => res.setHeader("Cache-Control", "no-cache");

  // Les fichiers de /assets ont une empreinte dans leur nom : ils ne changent jamais
  app.use("/assets", express.static(path.join(distPath, "assets"), { maxAge: "1y", immutable: true, fallthrough: false }));
  app.use(
    express.static(distPath, {
      index: false,
      setHeaders: (res, filePath) => {
        // La page et le service worker doivent toujours être à jour
        if (filePath.endsWith(".html") || filePath.endsWith("sw.js")) noCache(res);
      },
    }),
  );

  // Toutes les autres adresses sont des pages de l'application
  app.use("*", (_req, res) => {
    noCache(res);
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
