import type { Request } from "express";
import { isSecureRequest } from "./cookies";
import { ENV } from "./env";

/**
 * Adresse publique du site, utilisée pour construire les liens de retour de paiement.
 * APP_URL fait foi quand elle est renseignée ; sinon on se rabat sur l'adresse
 * par laquelle la requête est arrivée (pratique en développement).
 */
export function getBaseUrl(req: Request): string {
  if (process.env.APP_URL?.trim()) return ENV.appUrl;
  const host = req.get("host") || "localhost:3000";
  return `${isSecureRequest(req) ? "https" : "http"}://${host}`;
}
