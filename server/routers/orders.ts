import { z } from "zod";
import { TRPCError } from "@trpc/server";
import type { Order } from "../../drizzle/schema";
import { getBaseUrl } from "../_core/baseUrl";
import { verifyOrderKey } from "../_core/sessionToken";
import { publicProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { sendOrderStatusEmail } from "../email";
import { createOrder, orderItemsSchema } from "../orderService";
import { refundOrder, syncOrderPayment } from "../payments";
import { SLOT_MINUTES } from "../pricing";
import { snackProcedure } from "./_procedures";

const name = z.string().trim().min(1, "Indiquez votre nom").max(80);
const phone = z.string().trim().max(30).optional();
const email = z.string().trim().email("Email invalide").max(320).optional();
const notes = z.string().trim().max(500).optional();

/** États qu'un restaurant peut donner à une commande. */
const KITCHEN_STATUSES = ["pending", "validated", "refused", "preparing", "ready"] as const;

/**
 * Ce qu'un client voit en suivant sa commande avec son numéro.
 * Les numéros de commande étant courts, cette vue ne contient ni email,
 * ni téléphone, ni adresse.
 */
async function publicOrderView(order: Order) {
  const [items, snack] = await Promise.all([db.getOrderItemsByOrderId(order.id), db.getSnackById(order.snackId)]);
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    customerName: order.customerName.split(/\s+/)[0],
    pickupTime: order.pickupTime,
    createdAt: order.createdAt,
    totalAmount: order.totalAmount,
    deliveryCost: order.deliveryCost,
    discountAmount: order.discountAmount,
    loyaltyDiscount: order.loyaltyDiscount,
    orderType: order.orderType,
    refusalReason: order.refusalReason,
    items: items.map(item => ({
      id: item.id,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      subtotal: item.subtotal,
    })),
    snack: snack
      ? {
          name: snack.name,
          slug: snack.slug,
          phone: snack.phone,
          address: snack.address,
          logoUrl: snack.logoUrl,
          themeColor: snack.themeColor,
          prepDelayMinutes: snack.prepDelayMinutes,
        }
      : null,
  };
}

async function ownedOrder(orderId: number, snackId: number): Promise<Order> {
  const order = await db.getOrderById(orderId);
  if (!order || order.snackId !== snackId || db.HIDDEN_ORDER_STATUSES.includes(order.status)) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Commande introuvable" });
  }
  return order;
}

export const ordersRouter = router({
  /** Un client passe commande. Tous les montants sont recalculés par le serveur. */
  create: publicProcedure
    .input(
      z.object({
        snackSlug: z.string().max(80),
        customerName: name,
        customerPhone: phone,
        customerEmail: email,
        pickupTime: z.date(),
        notes,
        orderType: z.enum(["pickup", "delivery"]).default("pickup"),
        deliveryAddress: z.string().trim().max(300).optional(),
        deliveryCustomerLat: z.number().min(-90).max(90).optional(),
        deliveryCustomerLng: z.number().min(-180).max(180).optional(),
        items: orderItemsSchema,
        promoCode: z.string().trim().max(40).optional(),
        rewardId: z.number().int().optional(),
        payOnline: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const snack = await db.getSnackBySlug(input.snackSlug);
      if (!snack) throw new TRPCError({ code: "NOT_FOUND", message: "Restaurant introuvable" });
      return createOrder(snack, input, "customer", getBaseUrl(ctx.req));
    }),

  /** Le restaurant saisit lui-même une commande (téléphone, comptoir). */
  createManual: snackProcedure
    .input(
      z.object({
        customerName: z.string().trim().max(80).optional(),
        customerPhone: phone,
        customerEmail: email,
        pickupTime: z.date().optional(),
        notes,
        items: orderItemsSchema,
      }),
    )
    .mutation(async ({ ctx, input }) =>
      createOrder(
        ctx.snack,
        {
          ...input,
          customerName: input.customerName || "Client comptoir",
          pickupTime: input.pickupTime ?? new Date(Date.now() + 15 * 60_000),
          orderType: "pickup",
        },
        "staff",
        getBaseUrl(ctx.req),
      ),
    ),

  /** Suivi de commande par le client. */
  getByNumber: publicProcedure
    .input(z.object({ orderNumber: z.string().trim().max(20), snackSlug: z.string().max(80).optional() }))
    .query(async ({ input }) => {
      const snack = input.snackSlug ? await db.getSnackBySlug(input.snackSlug) : null;
      const order = await db.getOrderByNumber(input.orderNumber.toUpperCase(), snack?.id);
      if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "Commande introuvable" });
      return publicOrderView(order);
    }),

  /**
   * Retour de la page de paiement : le serveur vérifie auprès du prestataire
   * que la commande est réellement payée, puis renvoie son état.
   */
  confirmPayment: publicProcedure
    .input(z.object({ orderId: z.number().int(), orderNumber: z.string().max(20), key: z.string().max(64) }))
    .mutation(async ({ input }) => {
      if (!verifyOrderKey(input.orderId, input.orderNumber, input.key)) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Commande introuvable" });
      }
      const order = await syncOrderPayment(input.orderId);
      if (!order || order.orderNumber !== input.orderNumber) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Commande introuvable" });
      }
      return {
        orderNumber: order.orderNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
        // Tant que rien n'est payé, le client peut reprendre son paiement
        paymentUrl: order.status === "awaiting_payment" ? order.paymentUrl : null,
      };
    }),

  list: snackProcedure.query(({ ctx }) => db.getOrdersWithDetails(ctx.snack.id)),

  getById: snackProcedure.input(z.object({ id: z.number().int() })).query(async ({ ctx, input }) => {
    const [order] = await db.getOrdersWithDetails(ctx.snack.id, { orderId: input.id });
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "Commande introuvable" });
    return order;
  }),

  /** Historique complet, avec recherche et pages. */
  history: snackProcedure
    .input(
      z.object({
        search: z.string().max(80).optional(),
        status: z.enum(KITCHEN_STATUSES).optional(),
        page: z.number().int().min(1).max(100_000).default(1),
      }),
    )
    .query(({ ctx, input }) => db.searchOrders(ctx.snack.id, { ...input, pageSize: 25 })),

  /** Valider, préparer, terminer ou refuser une commande. Un refus rembourse le paiement en ligne. */
  updateStatus: snackProcedure
    .input(
      z.object({
        id: z.number().int(),
        status: z.enum(KITCHEN_STATUSES),
        refusalReason: z.string().trim().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const order = await ownedOrder(input.id, ctx.snack.id);
      if (order.status === "refused" && input.status !== "refused") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Une commande refusée ne peut pas être rouverte" });
      }

      await db.updateOrderStatus(order.id, input.status, input.refusalReason);

      const refund = input.status === "refused" ? await refundOrder(order) : "not_needed";

      if (input.status === "ready" && order.customerEmail) {
        await db
          .addLoyaltyPoints(order.snackId, order.customerEmail, order.id, order.totalAmount)
          .catch(error => console.error("[Fidélité] Points non attribués :", (error as Error).message));
      }

      const updated = await db.getOrderById(order.id);
      if (updated && updated.status !== order.status) {
        void sendOrderStatusEmail(updated).catch(error =>
          console.warn("[Email] Notification de statut non envoyée :", (error as Error).message),
        );
      }

      // refund = "refund_failed" : le restaurant doit rembourser à la main chez son prestataire
      return { success: true, refund };
    }),

  updatePickupTime: snackProcedure
    .input(z.object({ id: z.number().int(), pickupTime: z.date() }))
    .mutation(async ({ ctx, input }) => {
      const order = await ownedOrder(input.id, ctx.snack.id);
      await db.updateOrder(order.id, { pickupTime: input.pickupTime });
      return { success: true };
    }),

  /** Cocher une ligne préparée ; la commande avance toute seule vers « en préparation ». */
  toggleItemPrepared: snackProcedure
    .input(z.object({ orderId: z.number().int(), itemId: z.number().int(), isPrepared: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const order = await ownedOrder(input.orderId, ctx.snack.id);
      const changed = await db.updateOrderItemPrepared(order.id, input.itemId, input.isPrepared);
      if (!changed) throw new TRPCError({ code: "NOT_FOUND", message: "Ligne de commande introuvable" });

      if (input.isPrepared && (order.status === "pending" || order.status === "validated")) {
        await db.updateOrderStatus(order.id, "preparing");
        if (order.status === "pending") {
          const updated = await db.getOrderById(order.id);
          if (updated) void sendOrderStatusEmail({ ...updated, status: "validated" }).catch(() => {});
        }
      }
      return { success: true };
    }),

  /** Créneaux de retrait d'une journée, avec leur remplissage. */
  getAvailableSlots: publicProcedure
    .input(z.object({ snackSlug: z.string().max(80), date: z.date() }))
    .query(async ({ input }) => {
      const snack = await db.getSnackBySlug(input.snackSlug);
      if (!snack) throw new TRPCError({ code: "NOT_FOUND", message: "Restaurant introuvable" });

      const day = new Date(input.date);
      day.setHours(0, 0, 0, 0);
      const hours = (await db.getOpeningHoursBySnackId(snack.id)).filter(
        h => h.dayOfWeek === day.getDay() && !h.isClosed,
      );
      if (hours.length === 0) return [];

      const at = (hhmm: string) => {
        const [h, m] = hhmm.split(":").map(Number);
        const time = new Date(day);
        time.setHours(h, m, 0, 0);
        return time;
      };
      const ranges = hours.map(h => {
        const start = at(h.openTime);
        let end = at(h.closeTime);
        if (end <= start) end = new Date(end.getTime() + 24 * 60 * 60_000); // fermeture après minuit
        return { start, end };
      });

      const first = new Date(Math.min(...ranges.map(r => r.start.getTime())));
      const last = new Date(Math.max(...ranges.map(r => r.end.getTime())));
      const taken = await db.getActiveOrderPickupTimes(snack.id, first, last);

      // Un créneau = [heure, heure + 10 min[ : même règle que lors du contrôle à la commande
      const slotMs = SLOT_MINUTES * 60_000;
      const pickups = taken.map(t => new Date(t).getTime());

      const slots: Array<{ time: Date; ordersCount: number; isFull: boolean }> = [];
      for (const range of ranges) {
        for (let t = range.start.getTime(); t < range.end.getTime(); t += slotMs) {
          const ordersCount = pickups.filter(p => p >= t && p < t + slotMs).length;
          slots.push({ time: new Date(t), ordersCount, isFull: ordersCount >= snack.maxOrdersPerSlot });
        }
      }
      return slots.sort((a, b) => a.time.getTime() - b.time.getTime());
    }),
});
