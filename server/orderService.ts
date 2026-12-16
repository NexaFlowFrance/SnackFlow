/**
 * Création d'une commande.
 *
 * Le navigateur n'envoie que des identifiants (produits, variantes, suppléments)
 * et des quantités. Tous les montants sont recalculés ici à partir de la base :
 * prix promo, suppléments, frais de livraison, code promo.
 */

import { TRPCError } from "@trpc/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  orderItemSupplements,
  orderItems,
  orders,
  productSupplements,
  productVariants,
  products,
  supplements,
  type Order,
  type Snack,
} from "../drizzle/schema";
import * as db from "./db";
import { sendOrderPlacedEmails } from "./email";
import { setOrderConfirmedHandler, startCheckout } from "./payments";
import {
  MAX_ITEMS_PER_ORDER,
  MAX_QUANTITY_PER_ITEM,
  OrderRuleError,
  SLOT_MINUTES,
  computeDeliveryCost,
  computePromoDiscount,
  computeRewardDiscount,
  isWithinOpeningHours,
  priceLine,
  type PricedLine,
} from "./pricing";

// ---------------------------------------------------------------------------
// Données reçues du navigateur
// ---------------------------------------------------------------------------

const supplementRef = z
  .object({ id: z.number().int().optional(), supplementId: z.number().int().optional() })
  .transform(s => s.id ?? s.supplementId)
  .pipe(z.number().int());

export const orderItemsSchema = z
  .array(
    z.object({
      productId: z.number().int(),
      quantity: z.number().int().min(1).max(MAX_QUANTITY_PER_ITEM),
      variantId: z.number().int().optional(),
      comment: z.string().max(300).optional(),
      supplements: z.array(supplementRef).max(30).optional(),
    }),
  )
  .min(1, "Le panier est vide")
  .max(MAX_ITEMS_PER_ORDER);

export type OrderItemsInput = z.infer<typeof orderItemsSchema>;

export type NewOrderInput = {
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  pickupTime: Date;
  notes?: string | null;
  orderType: "pickup" | "delivery";
  deliveryAddress?: string | null;
  deliveryCustomerLat?: number | null;
  deliveryCustomerLng?: number | null;
  items: OrderItemsInput;
  promoCode?: string | null;
  /** Récompense fidélité que le client souhaite échanger contre ses points. */
  rewardId?: number | null;
  /** Le client souhaite payer en ligne (quand le restaurant laisse le choix). */
  payOnline?: boolean;
};

// ---------------------------------------------------------------------------
// Calcul des lignes
// ---------------------------------------------------------------------------

/** Recalcule chaque ligne du panier à partir des données en base. */
export async function priceItems(snackId: number, items: OrderItemsInput, now = new Date()): Promise<PricedLine[]> {
  const database = await db.getDb();
  if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Base de données indisponible" });

  const productIds = [...new Set(items.map(i => i.productId))];
  const variantIds = [...new Set(items.map(i => i.variantId).filter((v): v is number => v !== undefined))];

  const [productRows, linkRows, variantRows] = await Promise.all([
    database.select().from(products).where(and(eq(products.snackId, snackId), inArray(products.id, productIds))),
    database
      .select({ productId: productSupplements.productId, supplement: supplements })
      .from(productSupplements)
      .innerJoin(supplements, eq(productSupplements.supplementId, supplements.id))
      .where(and(inArray(productSupplements.productId, productIds), eq(supplements.snackId, snackId))),
    variantIds.length
      ? database.select().from(productVariants).where(inArray(productVariants.id, variantIds))
      : Promise.resolve([]),
  ]);

  const productById = new Map(productRows.map(p => [p.id, p]));
  const variantById = new Map(variantRows.map(v => [v.id, v]));
  const offered = new Map<string, (typeof linkRows)[number]["supplement"]>();
  for (const row of linkRows) offered.set(`${row.productId}:${row.supplement.id}`, row.supplement);

  return items.map(item => {
    const product = productById.get(item.productId);
    if (!product) throw new OrderRuleError("Un produit du panier n'existe plus");

    let variant = null;
    if (item.variantId !== undefined) {
      variant = variantById.get(item.variantId) ?? null;
      if (!variant || variant.productId !== product.id) {
        throw new OrderRuleError(`Variante invalide pour « ${product.name} »`);
      }
    }

    const chosen = (item.supplements ?? []).map(supplementId => {
      const supplement = offered.get(`${product.id}:${supplementId}`);
      if (!supplement) throw new OrderRuleError(`Supplément non proposé pour « ${product.name} »`);
      return supplement;
    });

    return priceLine({ quantity: item.quantity, product, variant, supplements: chosen }, now);
  });
}

// ---------------------------------------------------------------------------
// Création
// ---------------------------------------------------------------------------

export type CreatedOrder = {
  orderId: number;
  orderNumber: string;
  /** Présent quand le client doit être redirigé vers la page de paiement. */
  paymentUrl?: string;
};

function ruleError(error: unknown): never {
  if (error instanceof OrderRuleError) {
    throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
  }
  throw error;
}

/**
 * Crée une commande.
 * - source "customer" : commande passée par un client sur la page du restaurant.
 * - source "staff"    : commande saisie par le restaurant (téléphone, comptoir) ;
 *                       pas de contrôle d'horaires ni de créneau, paiement sur place.
 */
export async function createOrder(
  snack: Snack,
  input: NewOrderInput,
  source: "customer" | "staff",
  baseUrl: string,
): Promise<CreatedOrder> {
  const database = await db.getDb();
  if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Base de données indisponible" });

  const now = new Date();
  const byCustomer = source === "customer";

  if (byCustomer && !snack.isActive) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Ce restaurant ne prend pas de commandes pour le moment" });
  }

  // --- 1. Heure de retrait -------------------------------------------------
  const pickupTime = new Date(input.pickupTime);
  if (Number.isNaN(pickupTime.getTime())) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Heure de retrait invalide" });
  }
  if (byCustomer) {
    const tooOld = pickupTime.getTime() < now.getTime() - 5 * 60_000;
    const tooFar = pickupTime.getTime() > now.getTime() + 8 * 24 * 60 * 60_000;
    if (tooOld || tooFar) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Choisissez une heure de retrait à venir" });
    }

    const hours = await db.getOpeningHoursBySnackId(snack.id);
    if (!isWithinOpeningHours(hours, pickupTime)) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Le restaurant est fermé à cette heure" });
    }

    // Un créneau = [heure choisie, heure choisie + 10 min[ (même règle que getAvailableSlots)
    const from = new Date(pickupTime);
    from.setSeconds(0, 0);
    const to = new Date(from.getTime() + SLOT_MINUTES * 60_000);
    const taken = await db.getActiveOrderPickupTimes(snack.id, from, to);
    if (taken.length >= snack.maxOrdersPerSlot) {
      throw new TRPCError({ code: "CONFLICT", message: "Ce créneau est complet, merci d'en choisir un autre" });
    }
  }

  // --- 2. Articles ----------------------------------------------------------
  let lines: PricedLine[];
  try {
    lines = await priceItems(snack.id, input.items, now);
  } catch (error) {
    ruleError(error);
  }
  const itemsTotal = lines.reduce((sum, line) => sum + line.subtotal, 0);

  // --- 3. Livraison ---------------------------------------------------------
  let deliveryCost = 0;
  if (input.orderType === "delivery") {
    try {
      deliveryCost = computeDeliveryCost(snack, itemsTotal, {
        address: input.deliveryAddress,
        lat: input.deliveryCustomerLat,
        lng: input.deliveryCustomerLng,
      });
    } catch (error) {
      ruleError(error);
    }
  }

  // --- 4. Code promo (la remise porte sur les articles, pas sur la livraison) --
  let discountAmount = 0;
  let promoCodeId: number | null = null;
  const promoCode = input.promoCode?.trim();
  if (promoCode) {
    if (!input.customerEmail) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Indiquez votre email pour utiliser un code promo" });
    }
    const result = await db.validatePromoCode(promoCode, snack.id, input.customerEmail.toLowerCase(), itemsTotal);
    if (!result.valid || !result.promoCode) {
      throw new TRPCError({ code: "BAD_REQUEST", message: result.error || "Code promo invalide" });
    }
    promoCodeId = result.promoCode.id;
    discountAmount = computePromoDiscount(result.promoCode, itemsTotal);
  }

  // --- 4 bis. Récompense fidélité (les points sont débités tout de suite, rendus si la commande tombe) ---
  let loyaltyDiscount = 0;
  let loyaltyPointsSpent = 0;
  let loyaltyRewardId: number | null = null;
  if (input.rewardId && byCustomer) {
    if (!input.customerEmail) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Indiquez votre email pour utiliser vos points" });
    }
    const reward = (await db.getLoyaltyRewards(snack.id)).find(r => r.id === input.rewardId && r.isActive);
    if (!reward) throw new TRPCError({ code: "BAD_REQUEST", message: "Cette récompense n'est plus disponible" });

    loyaltyDiscount = computeRewardDiscount(reward, itemsTotal - discountAmount);
    if (loyaltyDiscount > 0) {
      const spent = await db.spendLoyaltyPoints(
        snack.id,
        input.customerEmail,
        reward.pointsCost,
        `Récompense « ${reward.name} »`,
      );
      if (!spent) throw new TRPCError({ code: "BAD_REQUEST", message: "Vous n'avez pas assez de points pour cette récompense" });
      loyaltyPointsSpent = reward.pointsCost;
      loyaltyRewardId = reward.id;
    }
  }

  const totalAmount = itemsTotal - discountAmount - loyaltyDiscount + deliveryCost;

  // --- 5. Paiement en ligne ou sur place -------------------------------------
  const onlineReady = db.isOnlinePaymentReady(snack);
  const payOnline =
    byCustomer && onlineReady && totalAmount > 0 && (snack.paymentMode === "online" || input.payOnline === true);

  // --- 6. Enregistrement (commande + lignes dans une seule transaction) -------
  const orderNumber = await db.generateOrderNumber(input.customerName, snack.id);
  const order = await database
    .transaction(async tx => {
    const [created] = await tx
      .insert(orders)
      .values({
        snackId: snack.id,
        orderNumber,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone?.trim() || null,
        customerEmail: input.customerEmail?.trim().toLowerCase() || null,
        pickupTime,
        status: payOnline ? "awaiting_payment" : byCustomer ? "pending" : "validated",
        totalAmount,
        notes: input.notes?.trim() || null,
        paymentStatus: payOnline ? "pending" : "none",
        orderType: input.orderType,
        deliveryAddress: input.orderType === "delivery" ? input.deliveryAddress?.trim() || null : null,
        deliveryCost,
        promoCodeId,
        discountAmount,
        loyaltyRewardId,
        loyaltyPointsSpent,
        loyaltyDiscount,
        isManual: !byCustomer,
      })
      .returning();

    // priceItems renvoie les lignes dans l'ordre du panier : lines[i] ↔ input.items[i]
    for (const [index, line] of lines.entries()) {
      const comment = input.items[index].comment;
      const [item] = await tx
        .insert(orderItems)
        .values({
          orderId: created.id,
          productId: line.productId,
          productName: line.productName,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          subtotal: line.subtotal,
          comment: comment?.trim() || null,
        })
        .returning({ id: orderItems.id });

      if (line.supplements.length > 0) {
        await tx.insert(orderItemSupplements).values(
          line.supplements.map(s => ({ orderItemId: item.id, supplementName: s.name, supplementPrice: s.price })),
        );
      }
    }
    return created;
  })
    .catch(async error => {
      // La commande n'a pas pu être enregistrée : on rend les points déjà débités
      if (loyaltyPointsSpent > 0 && input.customerEmail) {
        await db
          .spendLoyaltyPoints(snack.id, input.customerEmail, -loyaltyPointsSpent, "Points rendus - commande non enregistrée")
          .catch(() => {});
      }
      throw error;
    });

  // --- 7. Suite ---------------------------------------------------------------
  if (payOnline) {
    try {
      const paymentUrl = await startCheckout(order, snack, baseUrl);
      return { orderId: order.id, orderNumber, paymentUrl };
    } catch (error) {
      await db.cancelUnpaidOrder(order.id, "failed");
      console.error(`[Payment] Ouverture du paiement impossible pour ${orderNumber} :`, (error as Error).message);
      throw new TRPCError({
        code: "BAD_GATEWAY",
        message: "Le paiement en ligne est indisponible pour le moment. Réessayez dans un instant.",
      });
    }
  }

  await finalizePlacedOrder(order);
  return { orderId: order.id, orderNumber };
}

/**
 * Ce qui se passe quand une commande est réellement passée : tout de suite pour
 * un paiement sur place, ou une fois le paiement en ligne confirmé.
 */
async function finalizePlacedOrder(order: Order): Promise<void> {
  if (order.promoCodeId && order.discountAmount > 0 && order.customerEmail) {
    await db
      .applyPromoCode(order.promoCodeId, order.id, order.snackId, order.customerEmail, order.discountAmount)
      .catch(error => console.warn("[Promo] Utilisation non enregistrée :", (error as Error).message));
  }
  if (!order.isManual) {
    // Les emails ne doivent jamais faire échouer une commande
    void sendOrderPlacedEmails(order).catch(error =>
      console.warn("[Email] Notification de commande non envoyée :", (error as Error).message),
    );
  }
}

// Une commande payée en ligne suit le même chemin une fois le paiement confirmé
setOrderConfirmedHandler(finalizePlacedOrder);
