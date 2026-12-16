import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { generateTotpSecret, verifyTotpCode } from "../totp";

const codeSchema = z.string().trim().regex(/^\d{6}$/, "Le code comporte 6 chiffres");

/** Double authentification du compte connecté. */
export const twoFactorRouter = router({
  /** Prépare l'activation : renvoie le secret et le QR code à scanner. */
  generateSecret: protectedProcedure.mutation(async ({ ctx }) => {
    const qrcode = await import("qrcode");
    const { secret, otpauthUrl } = generateTotpSecret(ctx.user.email ?? "compte");
    return { secret, qrCode: await qrcode.toDataURL(otpauthUrl) };
  }),

  /** Active la double authentification après vérification d'un premier code. */
  enable: protectedProcedure
    .input(z.object({ secret: z.string().min(16).max(128), code: codeSchema }))
    .mutation(async ({ ctx, input }) => {
      if (!verifyTotpCode(input.secret, input.code)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Code d'authentification invalide" });
      }
      await db.enable2FA(ctx.user.id, input.secret);
      return { success: true };
    }),

  /** Désactive la double authentification (un code valide est exigé). */
  disable: protectedProcedure.input(z.object({ code: codeSchema })).mutation(async ({ ctx, input }) => {
    const user = await db.getUserById(ctx.user.id);
    if (!user?.twoFactorSecret) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "La double authentification n'est pas activée" });
    }
    if (!verifyTotpCode(user.twoFactorSecret, input.code)) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Code d'authentification invalide" });
    }
    await db.disable2FA(ctx.user.id);
    return { success: true };
  }),

  getStatus: protectedProcedure.query(async ({ ctx }) => {
    const user = await db.getUserById(ctx.user.id);
    return { enabled: user?.twoFactorEnabled || false };
  }),
});
