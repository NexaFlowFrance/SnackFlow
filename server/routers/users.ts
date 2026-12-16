import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "../_core/cookies";
import { passwordVersion, signSessionCookie } from "../_core/sessionToken";
import { protectedProcedure, router } from "../_core/trpc";
import * as db from "../db";

/** Règle commune à tous les mots de passe de l'application. */
export const passwordSchema = z
  .string()
  .min(8, "Le mot de passe doit contenir au moins 8 caractères")
  .max(200);

/** Gestion de son propre compte (email, mot de passe). */
export const usersRouter = router({
  updateEmail: protectedProcedure
    .input(z.object({ email: z.string().email().max(320) }))
    .mutation(async ({ ctx, input }) => {
      const existing = await db.getUserByEmail(input.email);
      if (existing && existing.id !== ctx.user.id) {
        throw new TRPCError({ code: "CONFLICT", message: "Cet email est déjà utilisé" });
      }

      await db.updateUserEmail(ctx.user.id, input.email);

      // Réémettre le cookie avec le nouvel email
      ctx.res.cookie(
        COOKIE_NAME,
        signSessionCookie({
          ...ctx.user,
          email: input.email,
          impersonatedBy: ctx.session?.impersonatedBy,
          pv: passwordVersion(ctx.user.password),
        }),
        getSessionCookieOptions(ctx.req),
      );
      return { success: true };
    }),

  updatePassword: protectedProcedure
    .input(z.object({
      currentPassword: z.string().min(1).max(200),
      newPassword: passwordSchema,
    }))
    .mutation(async ({ ctx, input }) => {
      const user = await db.getUserById(ctx.user.id);
      if (!user || !user.password) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Utilisateur non trouvé" });
      }

      const bcrypt = await import("bcryptjs");
      if (!(await bcrypt.compare(input.currentPassword, user.password))) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Mot de passe actuel incorrect" });
      }

      const newHash = await db.setUserPassword(ctx.user.id, input.newPassword);

      // Le changement déconnecte toutes les autres sessions ; on garde celle-ci ouverte.
      ctx.res.cookie(
        COOKIE_NAME,
        signSessionCookie({ ...user, impersonatedBy: ctx.session?.impersonatedBy, pv: passwordVersion(newHash) }),
        getSessionCookieOptions(ctx.req),
      );
      return { success: true };
    }),
});
