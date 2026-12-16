import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import {
  categories,
  loyaltyRewards,
  openingHours,
  productVariants,
  products,
  supplements,
} from "../drizzle/schema";
import { getDb } from "./db";

/**
 * Cloisonnement entre restaurants (mode multi-établissements).
 *
 * Toute modification ou suppression d'un objet identifié par son `id` doit
 * d'abord vérifier que cet objet appartient au restaurant du compte connecté.
 * Sans cela, un restaurateur pourrait modifier le menu d'un autre en devinant
 * un identifiant.
 */

type OwnedKind = "category" | "product" | "supplement" | "variant" | "openingHour" | "loyaltyReward";

const LABELS: Record<OwnedKind, string> = {
  category: "Catégorie",
  product: "Produit",
  supplement: "Supplément",
  variant: "Variante",
  openingHour: "Horaire",
  loyaltyReward: "Récompense",
};

async function belongsToSnack(kind: OwnedKind, id: number, snackId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Base de données indisponible" });

  switch (kind) {
    case "category":
      return (await db.select({ id: categories.id }).from(categories)
        .where(and(eq(categories.id, id), eq(categories.snackId, snackId))).limit(1)).length > 0;
    case "product":
      return (await db.select({ id: products.id }).from(products)
        .where(and(eq(products.id, id), eq(products.snackId, snackId))).limit(1)).length > 0;
    case "supplement":
      return (await db.select({ id: supplements.id }).from(supplements)
        .where(and(eq(supplements.id, id), eq(supplements.snackId, snackId))).limit(1)).length > 0;
    case "openingHour":
      return (await db.select({ id: openingHours.id }).from(openingHours)
        .where(and(eq(openingHours.id, id), eq(openingHours.snackId, snackId))).limit(1)).length > 0;
    case "loyaltyReward":
      return (await db.select({ id: loyaltyRewards.id }).from(loyaltyRewards)
        .where(and(eq(loyaltyRewards.id, id), eq(loyaltyRewards.snackId, snackId))).limit(1)).length > 0;
    case "variant":
      // Une variante appartient au restaurant de son produit
      return (await db.select({ id: productVariants.id }).from(productVariants)
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(and(eq(productVariants.id, id), eq(products.snackId, snackId))).limit(1)).length > 0;
  }
}

/** Lève une erreur « introuvable » si l'objet n'appartient pas à ce restaurant. */
export async function assertOwned(kind: OwnedKind, id: number, snackId: number): Promise<void> {
  if (!(await belongsToSnack(kind, id, snackId))) {
    throw new TRPCError({ code: "NOT_FOUND", message: `${LABELS[kind]} introuvable` });
  }
}

/** Même vérification pour une liste d'identifiants (réorganisation par glisser-déposer). */
export async function assertAllOwned(kind: OwnedKind, ids: number[], snackId: number): Promise<void> {
  for (const id of new Set(ids)) {
    await assertOwned(kind, id, snackId);
  }
}
