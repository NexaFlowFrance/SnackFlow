import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { verifyToken } from "../_core/sessionToken";
import { publicProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { isEmailConfigured, sendPersonalDataLinkEmail } from "../email";

/**
 * Droits RGPD des clients.
 *
 * Consulter ou supprimer ses données demande de prouver qu'on possède l'adresse
 * email : le client reçoit un lien signé, valable 30 minutes. Sans cela,
 * n'importe qui pourrait lire ou effacer les données d'un autre.
 */

type EmailToken = { snackId: number; email: string };

function readToken(purpose: string, token: string): EmailToken {
  const data = verifyToken<EmailToken>(purpose, token);
  if (!data || typeof data.snackId !== "number" || typeof data.email !== "string") {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Ce lien a expiré ou n'est plus valable" });
  }
  return data;
}

export const privacyRouter = router({
  /**
   * Demande d'accès à ses données : envoie le lien par email.
   * La réponse est identique que l'adresse soit connue ou non.
   */
  requestAccess: publicProcedure
    .input(z.object({ snackSlug: z.string().max(80), email: z.string().trim().email().max(320) }))
    .mutation(async ({ input }) => {
      const snack = await db.getSnackBySlug(input.snackSlug);
      if (!snack) throw new TRPCError({ code: "NOT_FOUND", message: "Restaurant introuvable" });

      if (!(await isEmailConfigured(snack.id))) {
        // Pas d'envoi d'email possible : le client doit s'adresser au restaurant
        return { sent: false as const, contactEmail: snack.email, contactPhone: snack.phone };
      }
      void sendPersonalDataLinkEmail(snack, input.email).catch(() => {});
      return { sent: true as const };
    }),

  /** Résumé des données détenues (avec le lien reçu par email). */
  getMyData: publicProcedure.input(z.object({ token: z.string().max(600) })).query(async ({ input }) => {
    const { snackId, email } = readToken("personal-data", input.token);
    const [summary, snack] = await Promise.all([db.getCustomerDataSummary(snackId, email), db.getSnackById(snackId)]);
    return { ...summary, restaurantName: snack?.name ?? "" };
  }),

  /** Droit à l'effacement (avec le lien reçu par email). */
  deleteMyData: publicProcedure.input(z.object({ token: z.string().max(600) })).mutation(async ({ input }) => {
    const { snackId, email } = readToken("personal-data", input.token);
    await db.deleteCustomerData(snackId, email);
    return { success: true };
  }),

  /** Désinscription des emails du restaurant (lien présent dans chaque email). */
  unsubscribe: publicProcedure.input(z.object({ token: z.string().max(600) })).mutation(async ({ input }) => {
    const { snackId, email } = readToken("unsubscribe", input.token);
    await db.optOutFromMarketing(snackId, email, "Désinscription par le lien de l'email");
    const snack = await db.getSnackById(snackId);
    return { success: true, restaurantName: snack?.name ?? "" };
  }),
});
