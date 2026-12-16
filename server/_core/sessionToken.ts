import { createHash, createHmac, timingSafeEqual } from "crypto";

/**
 * Jetons signés (HMAC-SHA256 avec JWT_SECRET).
 *
 * - Cookie de session : le contenu est signé, un cookie fabriqué ou modifié
 *   côté client est rejeté. Durée de vie absolue : 30 jours. Le jeton contient
 *   une empreinte du mot de passe : changer de mot de passe déconnecte toutes
 *   les autres sessions.
 * - Jetons à usage précis (lien de retour de paiement, lien RGPD envoyé par
 *   email…) : signés avec un « but » pour qu'un jeton ne puisse pas servir
 *   à autre chose, et limités dans le temps.
 */

const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export type SessionData = {
  id: number;
  email?: string | null;
  name?: string | null;
  role?: string | null;
  snackId?: number | null;
  /** Identifiant du super-administrateur qui emprunte l'identité de cet utilisateur. */
  impersonatedBy?: number;
  /** Empreinte du mot de passe au moment de la connexion. */
  pv?: string;
  iat?: number;
};

let warnedAboutDevSecret = false;

function getSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("FATAL: JWT_SECRET manquant ou trop court (32 caractères minimum)");
  }
  if (!warnedAboutDevSecret) {
    warnedAboutDevSecret = true;
    console.warn("JWT_SECRET absent ou trop court : secret de développement utilisé (INSECURE!)");
  }
  return "dev-insecure-session-secret-change-me-now!!";
}

/** À appeler au démarrage : arrête le serveur de production si le secret est absent. */
export function assertSecretConfigured(): void {
  getSecret();
}

function hmac(payload: string): string {
  return createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Empreinte courte d'un hash de mot de passe (ne permet pas de le retrouver). */
export function passwordVersion(passwordHash: string | null | undefined): string {
  return createHash("sha256").update(passwordHash ?? "").digest("base64url").slice(0, 12);
}

// ---------------------------------------------------------------------------
// Cookie de session
// ---------------------------------------------------------------------------

export function signSessionCookie(data: SessionData): string {
  const body: SessionData = {
    id: data.id,
    email: data.email,
    name: data.name,
    role: data.role,
    snackId: data.snackId,
    ...(data.impersonatedBy ? { impersonatedBy: data.impersonatedBy } : {}),
    ...(data.pv ? { pv: data.pv } : {}),
    iat: Date.now(),
  };
  const payload = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  return `${payload}.${hmac(`session.${payload}`)}`;
}

export function verifySessionCookie(value: unknown): SessionData | null {
  if (typeof value !== "string") return null;
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return null;

  const payload = value.slice(0, dot);
  if (!safeEqual(value.slice(dot + 1), hmac(`session.${payload}`))) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as SessionData;
    if (!data || !data.id) return null;
    if (!data.iat || Date.now() - data.iat > SESSION_MAX_AGE_MS) return null;
    return data;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Jetons à usage précis
// ---------------------------------------------------------------------------

/**
 * Crée un jeton signé pour un but donné, valable `ttlMs` millisecondes.
 * Exemple : signToken("gdpr", { email, snackId }, 30 * 60 * 1000)
 */
export function signToken(purpose: string, data: Record<string, unknown>, ttlMs: number): string {
  const payload = Buffer.from(JSON.stringify({ ...data, exp: Date.now() + ttlMs }), "utf8").toString("base64url");
  return `${payload}.${hmac(`${purpose}.${payload}`)}`;
}

/** Vérifie un jeton créé par signToken pour le même but. Retourne son contenu, ou null. */
export function verifyToken<T extends Record<string, unknown>>(purpose: string, token: unknown): T | null {
  if (typeof token !== "string") return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;

  const payload = token.slice(0, dot);
  if (!safeEqual(token.slice(dot + 1), hmac(`${purpose}.${payload}`))) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as T & { exp?: number };
    if (!data.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * Clé courte et stable qui prouve qu'on connaît une commande précise
 * (utilisée dans les liens de retour de paiement et de notification).
 */
export function orderKey(orderId: number, orderNumber: string): string {
  return hmac(`order.${orderId}.${orderNumber}`).slice(0, 24);
}

export function verifyOrderKey(orderId: number, orderNumber: string, key: unknown): boolean {
  return typeof key === "string" && safeEqual(key, orderKey(orderId, orderNumber));
}
