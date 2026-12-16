import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { ENV } from "../_core/env";
import { router } from "../_core/trpc";
import * as db from "../db";
import { PAYMENT_PROVIDER_IDS, getProvider, listProviders } from "../payments";
import { snackOwnerProcedure } from "./_procedures";

/**
 * Réglages du paiement en ligne (réservés au responsable du restaurant).
 * La clé secrète s'écrit mais ne se relit jamais : seul « configurée / non configurée » est renvoyé.
 */
export const paymentsRouter = router({
  /** Prestataires disponibles, avec l'aide à afficher pour chaque champ. */
  providers: snackOwnerProcedure.query(() => listProviders()),

  getSettings: snackOwnerProcedure.query(({ ctx }) => ({
    provider: ctx.snack.paymentProvider,
    mode: ctx.snack.paymentMode,
    publicKey: ctx.snack.paymentPublicKey,
    keyConfigured: !!ctx.snack.paymentSecretKey,
    /** Le paiement en ligne demande un site en HTTPS (exigé par les prestataires). */
    siteIsHttps: ENV.appUrl.startsWith("https://"),
  })),

  saveSettings: snackOwnerProcedure
    .input(
      z.object({
        provider: z.enum(["none", ...PAYMENT_PROVIDER_IDS] as [string, ...string[]]),
        /** "onsite" : sur place · "online" : en ligne obligatoire · "choice" : au choix du client */
        mode: z.enum(["onsite", "online", "choice"]),
        /** Laisser vide pour conserver la clé déjà enregistrée. */
        secretKey: z.string().trim().max(500).optional(),
        publicKey: z.string().trim().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.provider === "none") {
        await db.updatePaymentSettings(ctx.snack.id, { paymentProvider: "none", paymentMode: "onsite" });
        return { success: true };
      }

      const provider = getProvider(input.provider);
      if (!provider) throw new TRPCError({ code: "BAD_REQUEST", message: "Prestataire inconnu" });

      // Clé saisie maintenant, ou clé déjà enregistrée pour ce même prestataire
      const sameProvider = ctx.snack.paymentProvider === provider.id;
      const secretKey =
        input.secretKey || (sameProvider ? await db.getDecryptedPaymentSecretKey(ctx.snack.id) : null);
      if (!secretKey) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `Saisissez votre ${provider.secretKeyField.label.toLowerCase()} ${provider.label}` });
      }

      const publicKey = provider.publicKeyField
        ? input.publicKey || (sameProvider ? ctx.snack.paymentPublicKey : null) || null
        : null;
      const credentials = { secretKey, publicKey };

      const formatError = provider.validateCredentials(credentials);
      if (formatError) throw new TRPCError({ code: "BAD_REQUEST", message: formatError });

      // On vérifie auprès du prestataire que les identifiants fonctionnent avant d'enregistrer
      try {
        await provider.testCredentials(credentials);
      } catch (error) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Connexion à ${provider.label} impossible : ${(error as Error).message}`,
        });
      }

      await db.updatePaymentSettings(ctx.snack.id, {
        paymentProvider: provider.id,
        paymentMode: input.mode,
        secretKey: input.secretKey || undefined,
        publicKey,
      });
      return { success: true };
    }),
});
