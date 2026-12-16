import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router } from "../_core/trpc";
import * as db from "../db";
import { isEmailConfigured, sendCampaign } from "../email";
import { snackAdminProcedure, snackProcedure } from "./_procedures";

/**
 * Messages envoyés par le restaurant à ses clients.
 * Les destinataires sont toujours calculés par le serveur : les clients du
 * restaurant, moins ceux qui se sont désinscrits. Chaque email contient un
 * lien de désinscription.
 */
export const notificationsRouter = router({
  /** Nombre de clients joignables, et si l'envoi d'emails est possible. */
  customersCount: snackProcedure.query(async ({ ctx }) => {
    const emails = await db.getCustomerEmails(ctx.snack.id);
    return { count: emails.length, canSend: await isEmailConfigured(ctx.snack.id) };
  }),

  broadcastEmail: snackAdminProcedure
    .input(
      z.object({
        subject: z.string().trim().min(1).max(150),
        message: z.string().trim().min(1).max(5000),
        promoCodeId: z.number().int().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!(await isEmailConfigured(ctx.snack.id))) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Configurez d'abord l'envoi des emails dans les réglages",
        });
      }

      const recipients = (await db.getCustomerEmails(ctx.snack.id)).filter((e): e is string => !!e);
      if (recipients.length === 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Aucun client avec un email enregistré" });
      }

      const promo = input.promoCodeId ? await db.getPromoCodeById(input.promoCodeId, ctx.snack.id) : null;
      const result = await sendCampaign({
        snack: ctx.snack,
        recipients,
        subject: input.subject,
        message: input.message,
        promoCode: promo ? { code: promo.code, description: promo.description } : undefined,
      });
      return { ...result, total: recipients.length };
    }),
});
