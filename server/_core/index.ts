import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import * as db from "../db";
import { installLogRedaction, logRedactionMiddleware } from "../logRedaction";
import { prepareDatabase } from "../migrations";
import { syncOrderPayment } from "../payments";
import { appRouter } from "../routers";
import { startBackgroundTasks } from "../tasks";
import { createContext } from "./context";
import { isSecureRequest } from "./cookies";
import { assertSecretConfigured, verifyOrderKey } from "./sessionToken";
import { serveStatic } from "./static";

// Masque les clés et mots de passe qui pourraient apparaître dans les journaux
installLogRedaction();

const isDevelopment = process.env.NODE_ENV === "development";

// ---------------------------------------------------------------------------
// Sécurité HTTP
// ---------------------------------------------------------------------------

function securityHeaders(req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(self), payment=()");
  if (isSecureRequest(req)) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000");
  }
  if (!isDevelopment) {
    // En développement, Vite a besoin de scripts en ligne et de WebSockets
    res.setHeader(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:",
        "img-src 'self' data: blob: https:",
        // Géocodage de l'adresse de livraison (OpenStreetMap)
        "connect-src 'self' https://nominatim.openstreetmap.org",
        "worker-src 'self'",
        "manifest-src 'self'",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
      ].join("; "),
    );
  }
  next();
}

// ---------------------------------------------------------------------------
// Limitation de débit
// ---------------------------------------------------------------------------

const limiter = (windowMinutes: number, max: number, message: string, onlyFailures = false) =>
  rateLimit({
    windowMs: windowMinutes * 60_000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    // Pour la connexion, seuls les échecs comptent : plusieurs tablettes d'un même
    // restaurant (même adresse IP) peuvent se connecter autant que nécessaire.
    skipSuccessfulRequests: onlyFailures,
    skip: () => isDevelopment,
    message: { error: message },
  });

/**
 * Applique une limite à certaines procédures tRPC.
 * Le client regroupe ses appels (« batch ») : l'adresse contient alors plusieurs
 * noms séparés par des virgules. On regarde donc chaque nom, pour qu'une limite
 * ne puisse pas être contournée en glissant la procédure dans un lot.
 */
function limitProcedures(names: string[], handler: ReturnType<typeof rateLimit>) {
  const targeted = new Set(names);
  return (req: Request, res: Response, next: NextFunction) => {
    const called = decodeURIComponent(req.path.replace(/^\//, "")).split(",");
    if (called.some(name => targeted.has(name))) return handler(req, res, next);
    next();
  };
}

// ---------------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------------

async function startServer() {
  assertSecretConfigured();

  await prepareDatabase();
  await db.initializeStandaloneRestaurant();
  await db.syncSnackIdSequence();
  await db.ensureMasterAdmin();

  const app = express();
  const server = createServer(app);

  // Un reverse proxy (Caddy, nginx…) est placé devant : on lui fait confiance pour
  // l'adresse IP du visiteur et le protocole d'origine.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(securityHeaders);
  app.use(limiter(15, 1500, "Trop de requêtes, réessayez dans quelques minutes"));

  // Les images sont envoyées en base64 dans le corps JSON (10 Mo maximum par image)
  app.use(express.json({ limit: "15mb" }));
  app.use(logRedactionMiddleware());

  // Images envoyées par les restaurants (noms de fichiers aléatoires : cache long)
  app.use("/uploads", express.static("uploads", { maxAge: "30d", immutable: true, index: false, dotfiles: "deny" }));

  // Limites renforcées sur les points sensibles
  app.use("/api/trpc", limitProcedures(["auth.login"], limiter(15, 10, "Trop de tentatives de connexion, réessayez dans 15 minutes", true)));
  app.use("/api/trpc", limitProcedures(["orders.create"], limiter(15, 20, "Trop de commandes en peu de temps, réessayez dans quelques minutes")));
  app.use(
    "/api/trpc",
    limitProcedures(
      ["privacy.requestAccess", "promoCodes.preview", "loyalty.getCustomerBalance", "orders.getByNumber", "orders.confirmPayment"],
      limiter(15, 60, "Trop de requêtes, réessayez dans quelques minutes"),
    ),
  );
  app.use("/api/trpc", limitProcedures(["products.uploadImage"], limiter(60, 120, "Trop d'images envoyées, réessayez plus tard")));

  // État du service (surveillance, Docker)
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Notification d'un prestataire de paiement : on ne fait jamais confiance au
  // contenu reçu, on redemande simplement l'état du paiement au prestataire.
  app.all("/api/payments/notify/:orderId/:key", limiter(1, 120, "Too many requests"), async (req, res) => {
    try {
      const orderId = Number(req.params.orderId);
      const order = Number.isInteger(orderId) ? await db.getOrderById(orderId) : undefined;
      if (order && verifyOrderKey(order.id, order.orderNumber, req.params.key)) {
        await syncOrderPayment(order.id);
      }
    } catch (error) {
      console.warn("[Payment] Notification non traitée :", (error as Error).message);
    }
    res.status(200).json({ received: true });
  });

  // Manifeste PWA propre à chaque restaurant (nom, logo, couleur)
  app.get("/api/manifest/:slug", async (req, res) => {
    try {
      const snack = await db.getSnackBySlug(req.params.slug);
      if (!snack) return res.status(404).json({ error: "Restaurant introuvable" });

      const logo = snack.logoUrl;
      const icon = (size: number, purpose: "any" | "maskable") => ({
        src: logo || `/icons/icon-${purpose === "maskable" ? "maskable-" : ""}${size}x${size}.png`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose,
      });
      const start = db.isStandaloneMode() ? "/" : `/${snack.slug}`;

      res.setHeader("Content-Type", "application/manifest+json");
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.json({
        name: snack.name,
        short_name: snack.name.slice(0, 12),
        description: snack.description || `Commandez en ligne chez ${snack.name}`,
        id: start,
        scope: start,
        start_url: `${start}?source=pwa`,
        display: "standalone",
        orientation: "any",
        background_color: "#ffffff",
        theme_color: snack.themeColor || "#fb575d",
        icons: [icon(192, "any"), icon(512, "any"), icon(192, "maskable"), icon(512, "maskable")],
        categories: ["food", "lifestyle"],
      });
    } catch (error) {
      console.error("[Manifest] Erreur :", (error as Error).message);
      return res.status(500).json({ error: "Erreur interne" });
    }
  });

  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));

  // Toute autre adresse sous /api n'existe pas (évite de renvoyer la page web à un appel d'API)
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  if (isDevelopment) {
    const { setupVite } = await import("./vite");
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const stopTasks = startBackgroundTasks();

  const port = parseInt(process.env.PORT || "3000", 10);
  server.listen(port, "0.0.0.0", () => {
    console.log(`\nSnackFlow est prêt : http://localhost:${port}/`);
    console.log(`   Mode : ${db.isStandaloneMode() ? "un seul restaurant (STANDALONE)" : "multi-établissements (MULTI)"}\n`);
  });

  // Arrêt propre (docker stop, mise à jour) : on termine les requêtes en cours
  const shutdown = (signal: string) => {
    console.log(`\n${signal} reçu : arrêt en cours…`);
    stopTasks();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startServer().catch(error => {
  console.error("Démarrage impossible :", error instanceof Error ? error.message : error);
  process.exit(1);
});
