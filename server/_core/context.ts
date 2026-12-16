import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./cookies";
import { passwordVersion, verifySessionCookie, type SessionData } from "./sessionToken";
import * as db from "../db";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
  /** Contenu vérifié du cookie de session (dont impersonatedBy). */
  session: SessionData | null;
};

function parseCookies(cookieHeader?: string): Map<string, string> {
  const cookies = new Map<string, string>();
  if (!cookieHeader) return cookies;

  cookieHeader.split(";").forEach((cookie) => {
    const [name, ...rest] = cookie.trim().split("=");
    if (name && rest.length > 0) {
      cookies.set(name, rest.join("="));
    }
  });

  return cookies;
}

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;
  let session: SessionData | null = null;

  try {
    // Try local authentication first
    const cookies = parseCookies(opts.req.headers.cookie);
    const sessionCookie = cookies.get(COOKIE_NAME);

    if (sessionCookie) {
      try {
        let decoded = sessionCookie;
        try {
          decoded = decodeURIComponent(sessionCookie);
        } catch {
          // Cookie non encodé : on garde la valeur brute
        }

        // Seuls les cookies signés par le serveur sont acceptés
        const sessionData = verifySessionCookie(decoded);
        if (!sessionData) {
          const cookieOptions = getSessionCookieOptions(opts.req);
          opts.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
        }

        if (sessionData && sessionData.id) {
          const dbUser = await db.getUserById(sessionData.id);
          // La session n'est valable que pour le mot de passe avec lequel elle a été
          // ouverte : changer de mot de passe déconnecte toutes les autres sessions.
          const stillValid = !!dbUser && sessionData.pv === passwordVersion(dbUser.password);
          user = stillValid ? dbUser : null;

          // Rafraîchir le cookie à chaque requête pour prolonger la session
          if (user) {
            session = sessionData;
            const cookieOptions = getSessionCookieOptions(opts.req);
            opts.res.cookie(COOKIE_NAME, sessionCookie, cookieOptions);
          } else {
            // User not found in DB — clear stale cookie
            const cookieOptions = getSessionCookieOptions(opts.req);
            opts.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
          }
        }
      } catch (parseError) {
        // Unexpected error during session parsing
        console.error("Failed to parse session cookie:", parseError);
      }
    }
  } catch (error) {
    // Authentication is optional for public procedures.
    user = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
    session,
  };
}
