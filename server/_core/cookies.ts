import type { CookieOptions, Request } from "express";

/** La requête est-elle arrivée en HTTPS (directement ou via le reverse proxy) ? */
export function isSecureRequest(req: Request): boolean {
  if (req.protocol === "https") return true;

  const forwardedProto = req.headers["x-forwarded-proto"];
  if (!forwardedProto) return false;

  const protoList = Array.isArray(forwardedProto) ? forwardedProto : forwardedProto.split(",");
  return protoList.some(proto => proto.trim().toLowerCase() === "https");
}

/** Durée d'inactivité après laquelle il faut se reconnecter (une journée de service). */
const SESSION_IDLE_MS = 12 * 60 * 60 * 1000;

export function getSessionCookieOptions(
  req: Request
): Pick<CookieOptions, "httpOnly" | "path" | "sameSite" | "secure" | "maxAge"> {
  return {
    httpOnly: true,
    path: "/",
    // « lax » : le cookie n'est jamais envoyé par une requête lancée depuis un autre
    // site (protection CSRF), tout en restant présent quand on suit un lien.
    sameSite: "lax",
    secure: isSecureRequest(req),
    maxAge: SESSION_IDLE_MS,
  };
}
