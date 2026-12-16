import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "../_core/cookies";
import { passwordVersion, signSessionCookie } from "../_core/sessionToken";
import { publicProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { verifyTotpCode } from "../totp";

export const authRouter = router({
  me: publicProcedure.query(opts => {
    const u = opts.ctx.user;
    if (!u) return u;
    // Ne jamais renvoyer le hash du mot de passe ni le secret 2FA au client
    const { password, twoFactorSecret, ...safeUser } = u;
    return safeUser;
  }),

  login: publicProcedure
    .input(z.object({
      email: z.string().email().max(320),
      password: z.string().min(1).max(200),
      twoFactorCode: z.string().max(10).optional(), // Code 2FA optionnel
    }))
    .mutation(async ({ ctx, input }) => {
      // ── Constants for lockout policy ──
      const MAX_FAILED_ATTEMPTS = 5;
      const LOCKOUT_DURATIONS_MINUTES = [1, 5, 15, 30, 60]; // progressive
      const GENERIC_ERROR = 'Email ou mot de passe incorrect';

      /**
       * Anti-timing-attack: add a small random delay (50-200ms)
       * so response time is indistinguishable regardless of path.
       */
      const jitter = () =>
        new Promise<void>((resolve) =>
          setTimeout(resolve, 50 + Math.floor(Math.random() * 150))
        );

      const user = await db.getUserByEmail(input.email);

      if (!user || !user.password) {
        // Hash a dummy password so the response time is comparable
        // to a real bcrypt.compare — prevents user-enumeration via timing.
        const bcrypt = await import("bcryptjs");
        await bcrypt.compare(input.password, "$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWX");
        await jitter();
        throw new TRPCError({ code: 'UNAUTHORIZED', message: GENERIC_ERROR });
      }

      // ── Check account lockout ──
      if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
        const remainingMs = new Date(user.lockedUntil).getTime() - Date.now();
        const remainingMin = Math.ceil(remainingMs / 60000);
        await jitter();
        throw new TRPCError({
          code: 'TOO_MANY_REQUESTS',
          message: `Compte temporairement verrouillé. Réessayez dans ${remainingMin} minute(s).`,
        });
      }

      // Vérifier le mot de passe avec bcrypt
      const bcrypt = await import("bcryptjs");
      const isPasswordValid = await bcrypt.compare(input.password, user.password);

      if (!isPasswordValid) {
        // Record failed attempt and potentially lock account
        const attempts = await db.recordFailedLogin(user.id);

        if (attempts >= MAX_FAILED_ATTEMPTS) {
          // Progressive lockout duration
          const lockoutIndex = Math.min(
            Math.floor((attempts - MAX_FAILED_ATTEMPTS) / MAX_FAILED_ATTEMPTS),
            LOCKOUT_DURATIONS_MINUTES.length - 1
          );
          const lockoutMinutes = LOCKOUT_DURATIONS_MINUTES[lockoutIndex];
          const lockUntil = new Date(Date.now() + lockoutMinutes * 60 * 1000);
          await db.lockAccount(user.id, lockUntil);

          await jitter();
          throw new TRPCError({
            code: 'TOO_MANY_REQUESTS',
            message: `Trop de tentatives échouées. Compte verrouillé pour ${lockoutMinutes} minute(s).`,
          });
        }

        await jitter();
        throw new TRPCError({ code: 'UNAUTHORIZED', message: GENERIC_ERROR });
      }

      // Vérifier le 2FA si activé
      if (user.twoFactorEnabled && user.twoFactorSecret) {
        if (!input.twoFactorCode) {
          return {
            success: false,
            requires2FA: true,
            message: 'Code d\'authentification requis'
          };
        }

        const isValid = verifyTotpCode(user.twoFactorSecret, input.twoFactorCode);

        if (!isValid) {
          // Count 2FA failures as failed attempts too
          await db.recordFailedLogin(user.id);
          await jitter();
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: 'Code d\'authentification invalide'
          });
        }
      }

      // ── Successful login: reset lockout counters ──
      await db.resetLoginLockout(user.id);

      // Create session cookie
      const sessionData = {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        snackId: user.snackId,
      };

      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.cookie(
        COOKIE_NAME,
        signSessionCookie({ ...sessionData, pv: passwordVersion(user.password) }),
        cookieOptions,
      );
      await db.updateUserLastSignIn(user.id).catch(() => {});

      return { success: true, user: sessionData };
    }),

  logout: publicProcedure.mutation(({ ctx }) => {
    const cookieOptions = getSessionCookieOptions(ctx.req);
    ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
    return { success: true } as const;
  }),
});
