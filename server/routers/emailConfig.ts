import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router } from "../_core/trpc";
import * as db from "../db";
import { isEmailConfigured, sendTestEmail } from "../email";
import { snackOwnerProcedure } from "./_procedures";

/**
 * Réglages d'envoi des emails (SMTP) du restaurant.
 * Le mot de passe s'écrit mais ne se relit jamais.
 */
export const emailConfigRouter = router({
  get: snackOwnerProcedure.query(async ({ ctx }) => {
    const config = await db.getEmailConfig(ctx.snack.id);
    return {
      /** Vrai si des emails peuvent partir (réglages ci-dessous, ou configuration du serveur). */
      canSend: await isEmailConfigured(ctx.snack.id),
      config: config
        ? {
            smtpHost: config.smtpHost,
            smtpPort: config.smtpPort,
            smtpSecure: config.smtpSecure,
            smtpUser: config.smtpUser,
            passwordConfigured: !!config.smtpPassword,
            fromEmail: config.fromEmail,
            fromName: config.fromName,
            replyToEmail: config.replyToEmail,
            isActive: config.isActive,
            testStatus: config.testStatus,
            lastTestedAt: config.lastTestedAt,
          }
        : null,
    };
  }),

  save: snackOwnerProcedure
    .input(
      z.object({
        smtpHost: z.string().trim().min(1).max(200),
        smtpPort: z.number().int().min(1).max(65535),
        smtpSecure: z.boolean(),
        smtpUser: z.string().trim().min(1).max(320),
        /** Laisser vide pour conserver le mot de passe déjà enregistré. */
        smtpPassword: z.string().max(500).optional(),
        fromEmail: z.string().trim().email().max(320),
        fromName: z.string().trim().min(1).max(100),
        replyToEmail: z.string().trim().email().max(320).optional(),
        isActive: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await db.getEmailConfig(ctx.snack.id);
      if (!input.smtpPassword && !existing?.smtpPassword) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Saisissez le mot de passe SMTP" });
      }
      await db.upsertEmailConfig(ctx.snack.id, {
        provider: "smtp",
        ...input,
        smtpPassword: input.smtpPassword || undefined,
      });
      return { success: true };
    }),

  /** Envoie un email de test à l'adresse indiquée et renvoie l'erreur exacte en cas d'échec. */
  test: snackOwnerProcedure
    .input(z.object({ to: z.string().trim().email().max(320) }))
    .mutation(async ({ ctx, input }) => {
      const result = await sendTestEmail(ctx.snack.id, input.to);
      if (await db.getEmailConfig(ctx.snack.id)) {
        await db.updateEmailConfigTestStatus(ctx.snack.id, result.success ? "success" : "failed", result.error);
      }
      return result;
    }),

  delete: snackOwnerProcedure.mutation(async ({ ctx }) => {
    await db.deleteEmailConfig(ctx.snack.id);
    return { success: true };
  }),
});
