import { TRPCError } from "@trpc/server";
import { protectedProcedure } from "../_core/trpc";
import * as db from "../db";

/**
 * Niveaux d'accès de l'API.
 *
 * - publicProcedure       : tout le monde (clients qui commandent).
 * - protectedProcedure    : n'importe quel compte connecté.
 * - snackProcedure        : compte rattaché à un restaurant ; `ctx.snack` est ce restaurant.
 *                           En mode STANDALONE, c'est toujours le restaurant de l'installation.
 * - snackOwnerProcedure   : le responsable du restaurant uniquement (réglages sensibles :
 *                           paiement, emails, comptes de l'équipe).
 * - superAdminProcedure   : l'administrateur de l'installation (rôle « admin »).
 *                           En mode MULTI, c'est lui qui crée et gère les restaurants.
 */

export const snackProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  let snack;
  try {
    snack = await db.getCurrentRestaurant(ctx);
  } catch {
    throw new TRPCError({ code: "FORBIDDEN", message: "Aucun restaurant n'est associé à ce compte" });
  }
  return next({ ctx: { ...ctx, snack } });
});

/** Alias conservé : gestion courante du restaurant (menu, commandes, horaires…). */
export const snackAdminProcedure = snackProcedure;

export const snackOwnerProcedure = snackProcedure.use(async ({ ctx, next }) => {
  let isOwner = ctx.user.role === "admin" || ctx.snack.ownerId === ctx.user.id;

  // Mode multi-établissements : si le restaurant a été créé par l'administrateur sans
  // responsable désigné, les comptes rattachés au restaurant en sont les responsables.
  if (!isOwner && db.isMultiMode() && ctx.user.snackId === ctx.snack.id) {
    const owner = await db.getUserById(ctx.snack.ownerId);
    isOwner = !owner || owner.role === "admin";
  }

  if (!isOwner) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Réservé au responsable du restaurant" });
  }
  return next({ ctx });
});

export const superAdminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  if (ctx.user.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Réservé à l'administrateur" });
  }
  return next({ ctx });
});

/** Opérations qui n'ont de sens qu'en mode multi-établissements. */
export const multiOnlyProcedure = superAdminProcedure.use(async ({ ctx, next }) => {
  if (db.isStandaloneMode()) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Disponible uniquement en mode multi-établissements" });
  }
  return next({ ctx });
});
