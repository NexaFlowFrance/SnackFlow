/**
 * Service de paiement en ligne.
 *
 * Parcours d'une commande payée en ligne :
 *   1. la commande est créée avec le statut « awaiting_payment » (invisible en cuisine) ;
 *   2. startCheckout() ouvre une session chez le prestataire, pour le montant
 *      calculé par le serveur, et renvoie la page de paiement ;
 *   3. au retour du client, à la notification du prestataire, ou au plus tard
 *      par la tâche de fond, syncOrderPayment() demande au prestataire si le
 *      paiement est réellement encaissé, puis confirme ou annule la commande.
 *
 * Le serveur ne fait jamais confiance à ce que dit le navigateur : seul l'état
 * lu chez le prestataire, avec la clé secrète du restaurant, fait foi.
 */

import type { Order, Snack } from "../../drizzle/schema";
import * as db from "../db";
import { orderKey } from "../_core/sessionToken";
import { mollie } from "./providers/mollie";
import { payplug } from "./providers/payplug";
import { stancer } from "./providers/stancer";
import { stripe } from "./providers/stripe";
import { sumup } from "./providers/sumup";
import type { PaymentProvider, PaymentProviderId, ProviderCredentials } from "./types";

export type { PaymentProvider, PaymentProviderId, ProviderCredentials } from "./types";

const PROVIDERS: Record<PaymentProviderId, PaymentProvider> = { stancer, stripe, mollie, payplug, sumup };

/** Au-delà de ce délai sans paiement, la commande est annulée et le créneau libéré. */
export const PAYMENT_WINDOW_MINUTES = 45;

export const PAYMENT_PROVIDER_IDS = Object.keys(PROVIDERS) as PaymentProviderId[];

export function getProvider(id: string | null | undefined): PaymentProvider | null {
  return id && id in PROVIDERS ? PROVIDERS[id as PaymentProviderId] : null;
}

/** Description des prestataires pour l'écran de réglages (aucune fonction, aucune clé). */
export function listProviders() {
  return Object.values(PROVIDERS).map(p => ({
    id: p.id,
    label: p.label,
    tagline: p.tagline,
    website: p.website,
    minAmount: p.minAmount,
    secretKeyField: p.secretKeyField,
    publicKeyField: p.publicKeyField ?? null,
  }));
}

async function loadCredentials(snack: Pick<Snack, "id" | "paymentPublicKey">): Promise<ProviderCredentials | null> {
  const secretKey = await db.getDecryptedPaymentSecretKey(snack.id);
  if (!secretKey) return null;
  return { secretKey, publicKey: snack.paymentPublicKey };
}

/** Une URL est-elle joignable depuis Internet (donc utilisable comme webhook) ? */
export function isPublicHttpsUrl(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== "https:") return false;
    if (hostname === "localhost" || hostname.endsWith(".local") || hostname.endsWith(".localhost")) return false;
    if (/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)/.test(hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Ouvre une session de paiement pour une commande en attente de paiement.
 * Retourne la page de paiement vers laquelle rediriger le client.
 */
export async function startCheckout(order: Order, snack: Snack, baseUrl: string): Promise<string> {
  const provider = getProvider(snack.paymentProvider);
  const credentials = provider ? await loadCredentials(snack) : null;
  if (!provider || !credentials) {
    throw new Error("Le paiement en ligne n'est pas configuré pour ce restaurant");
  }
  if (order.totalAmount < provider.minAmount) {
    throw new Error(`Montant minimum pour un paiement en ligne : ${(provider.minAmount / 100).toFixed(2)} €`);
  }

  const key = orderKey(order.id, order.orderNumber);
  const back = `${baseUrl}/paiement/retour?commande=${encodeURIComponent(order.orderNumber)}&id=${order.id}&cle=${key}`;
  const notifyUrl = `${baseUrl}/api/payments/notify/${order.id}/${key}`;

  const session = await provider.createCheckout(credentials, {
    amount: order.totalAmount,
    orderNumber: order.orderNumber,
    reference: `${order.id}-${order.orderNumber}`,
    description: `Commande ${order.orderNumber} - ${snack.name}`,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    returnUrl: back,
    cancelUrl: `${back}&annule=1`,
    notifyUrl: isPublicHttpsUrl(notifyUrl) ? notifyUrl : undefined,
  });

  await db.updateOrder(order.id, {
    paymentProvider: provider.id,
    paymentId: session.paymentId,
    paymentUrl: session.redirectUrl,
    paymentStatus: "pending",
  });
  return session.redirectUrl;
}

type ConfirmedHandler = (order: Order) => Promise<void>;
let onConfirmed: ConfirmedHandler = async () => {};

/** Enregistre ce qu'il faut faire quand une commande payée part en cuisine (emails, code promo…). */
export function setOrderConfirmedHandler(handler: ConfirmedHandler): void {
  onConfirmed = handler;
}

/**
 * Interroge le prestataire et met la commande à jour en conséquence.
 * Sans effet si la commande n'attend rien. Peut être appelée autant de fois
 * que nécessaire, y compris en parallèle.
 */
export async function syncOrderPayment(orderId: number): Promise<Order | undefined> {
  const order = await db.getOrderById(orderId);
  if (!order) return order;

  // Session de paiement jamais ouverte (prestataire injoignable à la commande)
  if (order.status === "awaiting_payment" && !order.paymentId) {
    const minutes = (Date.now() - new Date(order.createdAt).getTime()) / 60_000;
    if (minutes > 5) await db.cancelUnpaidOrder(order.id, "failed");
    return db.getOrderById(order.id);
  }
  if (!order.paymentId || !order.paymentProvider) return order;

  const awaiting = order.status === "awaiting_payment";
  const cancelledButOpen = order.status === "cancelled" && order.paymentStatus === "pending";
  if (!awaiting && !cancelledButOpen) return order;

  const snack = await db.getSnackById(order.snackId);
  const provider = getProvider(order.paymentProvider);
  const credentials = snack && provider ? await loadCredentials(snack) : null;
  if (!snack || !provider || !credentials) return order;

  let state;
  try {
    state = await provider.getCheckout(credentials, order.paymentId);
  } catch (error) {
    console.warn(`[Payment] Vérification impossible pour la commande ${order.orderNumber} :`, (error as Error).message);
    return order;
  }

  const ageMinutes = (Date.now() - new Date(order.createdAt).getTime()) / 60_000;

  if (state.status === "paid") {
    // Le montant encaissé doit couvrir le total calculé par le serveur
    const amountOk = state.amount === undefined || state.amount >= order.totalAmount;

    if (awaiting && amountOk) {
      const confirmed = await db.confirmOrderPayment(order.id, state.paymentRef);
      if (confirmed) {
        console.log(`[Payment] Commande ${order.orderNumber} payée (${provider.label})`);
        await onConfirmed(confirmed).catch(error =>
          console.error(`[Payment] Suite de confirmation en erreur pour ${order.orderNumber} :`, error),
        );
      }
    } else {
      // Payée après annulation, ou montant insuffisant : on rembourse aussitôt
      if (awaiting) await db.cancelUnpaidOrder(order.id, "pending");
      if (await db.transitionPaymentStatus(order.id, "pending", "paid")) {
        await db.updateOrder(order.id, { paymentRef: state.paymentRef ?? null });
        const fresh = await db.getOrderById(order.id);
        if (fresh) await refundOrder(fresh);
      }
    }
  } else if (state.status === "failed" || state.status === "expired") {
    if (awaiting) await db.cancelUnpaidOrder(order.id, "failed");
    else await db.transitionPaymentStatus(order.id, "pending", "failed");
  } else if (awaiting && ageMinutes > PAYMENT_WINDOW_MINUTES) {
    // Toujours rien : on libère le créneau, mais on continue de surveiller le paiement
    await db.cancelUnpaidOrder(order.id, "pending");
  }

  return db.getOrderById(order.id);
}

export type RefundOutcome = "refunded" | "refund_failed" | "not_needed";

/**
 * Rembourse intégralement une commande payée en ligne.
 * Ne fait rien si elle n'a pas été payée en ligne, ou si elle est déjà remboursée.
 */
export async function refundOrder(order: Order): Promise<RefundOutcome> {
  if (order.paymentStatus !== "paid" || !order.paymentId) return "not_needed";

  // Verrou : un seul remboursement possible, même en cas d'appels simultanés
  if (!(await db.transitionPaymentStatus(order.id, "paid", "refunding"))) return "not_needed";

  try {
    const snack = await db.getSnackById(order.snackId);
    const provider = getProvider(order.paymentProvider);
    const credentials = snack && provider ? await loadCredentials(snack) : null;
    if (!provider || !credentials) throw new Error("configuration de paiement introuvable");

    await provider.refund(credentials, {
      paymentId: order.paymentId,
      paymentRef: order.paymentRef,
      amount: order.totalAmount,
    });
    await db.transitionPaymentStatus(order.id, "refunding", "refunded");
    console.log(`[Payment] Commande ${order.orderNumber} remboursée`);
    return "refunded";
  } catch (error) {
    await db.transitionPaymentStatus(order.id, "refunding", "refund_failed");
    console.error(`[Payment] Remboursement impossible pour ${order.orderNumber} :`, (error as Error).message);
    return "refund_failed";
  }
}

/** Tâche de fond : rattrape les paiements dont le retour navigateur n'est jamais arrivé. */
export async function reconcilePayments(): Promise<void> {
  const pending = [...(await db.getOrdersAwaitingPayment()), ...(await db.getCancelledOrdersWithOpenPayment())];
  for (const order of pending) {
    await syncOrderPayment(order.id).catch(error =>
      console.warn(`[Payment] Rattrapage en erreur pour ${order.orderNumber} :`, (error as Error).message),
    );
  }
}
