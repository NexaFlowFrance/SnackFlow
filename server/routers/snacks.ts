import { z } from "zod";
import { TRPCError } from "@trpc/server";
import type { Snack } from "../../drizzle/schema";
import { ENV } from "../_core/env";
import { publicProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { getProvider } from "../payments";
import { snackAdminProcedure, snackProcedure } from "./_procedures";

/**
 * Ce que tout le monde peut voir d'un restaurant (page de commande).
 * Aucune donnée de configuration interne n'en fait partie.
 */
export function publicSnackView(snack: Snack) {
  const onlinePaymentAvailable = db.isOnlinePaymentReady(snack);
  return {
    id: snack.id,
    name: snack.name,
    slug: snack.slug,
    description: snack.description,
    address: snack.address,
    phone: snack.phone,
    email: snack.email,
    logoUrl: snack.logoUrl,
    siret: snack.siret,
    tva: snack.tva,
    legalName: snack.legalName,
    legalText: snack.legalText,
    cguText: snack.cguText,
    isActive: snack.isActive,
    maxOrdersPerSlot: snack.maxOrdersPerSlot,
    prepDelayMinutes: snack.prepDelayMinutes,
    themeColor: snack.themeColor,
    deliveryEnabled: snack.deliveryEnabled,
    deliveryMaxKm: snack.deliveryMaxKm,
    deliveryBasePrice: snack.deliveryBasePrice,
    deliveryPricePerKm: snack.deliveryPricePerKm,
    deliveryMinOrder: snack.deliveryMinOrder,
    restaurantLat: snack.restaurantLat,
    restaurantLng: snack.restaurantLng,
    /** "onsite" | "online" | "choice" : ramené à "onsite" si le paiement en ligne n'est pas prêt. */
    paymentMode: onlinePaymentAvailable ? snack.paymentMode : "onsite",
    onlinePaymentAvailable,
    paymentProviderLabel: onlinePaymentAvailable ? (getProvider(snack.paymentProvider)?.label ?? null) : null,
  };
}

const text = (max: number) => z.string().trim().max(max);
export const slugSchema = z.string().min(2).max(60).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Lettres minuscules, chiffres et tirets uniquement");

/** Adresses réservées par l'application : un restaurant ne peut pas les utiliser comme identifiant. */
const RESERVED_SLUGS = new Set([
  "api", "assets", "uploads", "icons", "login", "dashboard", "orders", "manage", "settings", "my-account", "statistics", "customers", "order-detail",
  "admin", "support-dashboard", "setup", "setup-standalone", "track", "order", "paiement", "fidelite",
  "mes-donnees", "unsubscribe", "mentions-legales", "404", "sw.js", "manifest.json", "landing.html",
]);

export async function assertSlugFree(slug: string, currentSnackId?: number) {
  if (RESERVED_SLUGS.has(slug)) {
    throw new TRPCError({ code: "CONFLICT", message: "Cet identifiant est réservé, choisissez-en un autre" });
  }
  const existing = await db.getSnackBySlug(slug);
  if (existing && existing.id !== currentSnackId) {
    throw new TRPCError({ code: "CONFLICT", message: "Cet identifiant est déjà utilisé" });
  }
}

export const snacksRouter = router({
  /** Liste publique des restaurants ouverts aux commandes. */
  list: publicProcedure.query(async () => {
    // Avec un seul restaurant, il reste visible même s'il a suspendu ses commandes
    const all = await db.getAllSnacks();
    return all.filter(s => s.slug && (s.isActive || db.isStandaloneMode())).map(publicSnackView);
  }),

  /** Restaurant du compte connecté (réglages complets, sans la clé secrète de paiement). */
  current: snackProcedure.query(({ ctx }) => db.sanitizeSnackForClient(ctx.snack)),

  /** Adresse de la page de commande à partager aux clients, avec son QR code. */
  shareInfo: snackProcedure.query(async ({ ctx }) => {
    const url = db.isStandaloneMode() ? ENV.appUrl : `${ENV.appUrl}/${ctx.snack.slug}`;
    const qrcode = await import("qrcode");
    return { url, qrCode: await qrcode.toDataURL(url, { width: 512, margin: 2 }) };
  }),

  /** Page de commande d'un restaurant. */
  getBySlug: publicProcedure.input(z.object({ slug: z.string().max(80) })).query(async ({ input }) => {
    const snack = await db.getSnackBySlug(input.slug);
    if (!snack) throw new TRPCError({ code: "NOT_FOUND", message: "Restaurant introuvable" });
    return publicSnackView(snack);
  }),

  update: snackAdminProcedure
    .input(
      z.object({
        name: text(120).min(1).optional(),
        slug: slugSchema.optional(),
        description: text(1000).optional(),
        address: text(300).optional(),
        phone: text(40).optional(),
        email: z.string().email().max(320).or(z.literal("")).optional(),
        logoUrl: text(500).optional(),
        isActive: z.boolean().optional(),
        siret: text(40).optional(),
        tva: text(40).optional(),
        legalName: text(200).optional(),
        legalText: text(20000).optional(),
        cguText: text(20000).optional(),
        maxOrdersPerSlot: z.number().int().min(1).max(50).optional(),
        autoRefuseMinutes: z.number().int().min(0).max(120).optional(),
        themeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        deliveryEnabled: z.boolean().optional(),
        deliveryMaxKm: z.number().int().min(1).max(100).optional(),
        deliveryBasePrice: z.number().int().min(0).max(100000).optional(),
        deliveryPricePerKm: z.number().int().min(0).max(100000).optional(),
        deliveryMinOrder: z.number().int().min(0).max(1000000).optional(),
        restaurantLat: text(30).optional(),
        restaurantLng: text(30).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.slug) await assertSlugFree(input.slug, ctx.snack.id);
      if (input.logoUrl && !/^(\/uploads\/|https:\/\/)/.test(input.logoUrl)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Logo invalide" });
      }
      await db.updateSnack(ctx.snack.id, { ...input, email: input.email === "" ? null : input.email });
      return { success: true };
    }),

  /**
   * Première configuration en mode STANDALONE (nom du restaurant).
   * Ouverte à tous tant que le restaurant n'a pas de nom ; ensuite réservée à l'administrateur.
   */
  updateStandaloneRestaurant: publicProcedure
    .input(
      z.object({
        name: text(120).min(1),
        slug: slugSchema,
        description: text(1000).optional(),
        address: text(300).optional(),
        phone: text(40).optional(),
        email: z.string().email().max(320).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!db.isStandaloneMode()) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Disponible uniquement en mode un seul restaurant" });
      }

      const current = await db.getCurrentRestaurant(ctx).catch(() => null);
      const alreadyConfigured = !!current?.name?.trim();
      if (alreadyConfigured && ctx.user?.role !== "admin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Restaurant déjà configuré : connectez-vous pour le modifier",
        });
      }

      const snackId = parseInt(process.env.STATIC_RESTAURANT_ID || "1", 10);
      await assertSlugFree(input.slug, snackId);
      await db.updateSnack(snackId, input);
      return { success: true };
    }),
});
