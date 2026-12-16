import { clip, providerRequest } from "../http";
import type { PaymentProvider } from "../types";

const API = "https://api.stripe.com/v1";
const NAME = "Stripe";

const auth = (secretKey: string) => ({ Authorization: `Bearer ${secretKey}` });

/**
 * Stripe : Checkout (page de paiement hébergée).
 * Documentation : https://docs.stripe.com/api/checkout/sessions
 */
export const stripe: PaymentProvider = {
  id: "stripe",
  label: "Stripe",
  tagline: "Le plus répandu : CB, Apple Pay, Google Pay, et de nombreux moyens de paiement.",
  website: "https://stripe.com/fr",
  minAmount: 50,
  secretKeyField: {
    label: "Clé secrète",
    placeholder: "sk_live_…",
    help: "Dans votre tableau de bord Stripe : Développeurs → Clés API. Commence par sk_live_ (ou sk_test_ en mode test).",
  },

  validateCredentials({ secretKey }) {
    if (!/^(sk|rk)_(test|live)_\w+$/.test(secretKey)) return "La clé secrète Stripe doit commencer par sk_live_ ou sk_test_";
    return null;
  },

  async testCredentials({ secretKey }) {
    await providerRequest(NAME, `${API}/balance`, { headers: auth(secretKey) });
  },

  async createCheckout({ secretKey }, request) {
    const form = new URLSearchParams({
      mode: "payment",
      locale: "fr",
      success_url: request.returnUrl,
      cancel_url: request.cancelUrl,
      client_reference_id: request.reference,
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": "eur",
      "line_items[0][price_data][unit_amount]": String(request.amount),
      "line_items[0][price_data][product_data][name]": clip(request.description, 250),
      "payment_intent_data[description]": clip(request.description, 500),
      "metadata[order_number]": request.orderNumber,
      // La session expire au bout de 31 minutes (minimum autorisé par Stripe : 30)
      expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
    });
    if (request.customerEmail) form.set("customer_email", request.customerEmail);

    const session = await providerRequest<{ id: string; url: string }>(NAME, `${API}/checkout/sessions`, {
      headers: auth(secretKey),
      body: form,
    });
    return { paymentId: session.id, redirectUrl: session.url };
  },

  async getCheckout({ secretKey }, paymentId) {
    const session = await providerRequest<{
      status: string;
      payment_status: string;
      amount_total: number;
      payment_intent: string | null;
    }>(NAME, `${API}/checkout/sessions/${encodeURIComponent(paymentId)}`, { headers: auth(secretKey) });

    if (session.payment_status === "paid") {
      return { status: "paid", amount: session.amount_total, paymentRef: session.payment_intent ?? undefined };
    }
    if (session.status === "expired") return { status: "expired" };
    return { status: "pending" };
  },

  async refund({ secretKey }, request) {
    if (!request.paymentRef) throw new Error("Référence de paiement Stripe manquante");
    await providerRequest(NAME, `${API}/refunds`, {
      headers: auth(secretKey),
      body: new URLSearchParams({ payment_intent: request.paymentRef, amount: String(request.amount) }),
    });
  },
};
