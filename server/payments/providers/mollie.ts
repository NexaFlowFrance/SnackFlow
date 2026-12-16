import { centsToDecimalString, clip, decimalToCents, providerRequest } from "../http";
import type { PaymentProvider } from "../types";

const API = "https://api.mollie.com/v2";
const NAME = "Mollie";

const auth = (secretKey: string) => ({ Authorization: `Bearer ${secretKey}` });

/**
 * Mollie : page de paiement hébergée.
 * Documentation : https://docs.mollie.com/reference/create-payment
 */
export const mollie: PaymentProvider = {
  id: "mollie",
  label: "Mollie",
  tagline: "Européen, simple à ouvrir : CB, Apple Pay, Bancontact, PayPal…",
  website: "https://www.mollie.com/fr",
  minAmount: 100,
  secretKeyField: {
    label: "Clé API",
    placeholder: "live_…",
    help: "Dans votre tableau de bord Mollie : Développeurs → Clés API. Commence par live_ (ou test_ en mode test).",
  },

  validateCredentials({ secretKey }) {
    if (!/^(test|live)_\w+$/.test(secretKey)) return "La clé API Mollie doit commencer par live_ ou test_";
    return null;
  },

  async testCredentials({ secretKey }) {
    await providerRequest(NAME, `${API}/methods`, { headers: auth(secretKey) });
  },

  async createCheckout({ secretKey }, request) {
    const payment = await providerRequest<{ id: string; _links: { checkout?: { href: string } } }>(
      NAME,
      `${API}/payments`,
      {
        headers: auth(secretKey),
        body: {
          amount: { currency: "EUR", value: centsToDecimalString(request.amount) },
          description: clip(request.description, 255),
          redirectUrl: request.returnUrl,
          cancelUrl: request.cancelUrl,
          ...(request.notifyUrl ? { webhookUrl: request.notifyUrl } : {}),
          locale: "fr_FR",
          metadata: { orderNumber: request.orderNumber, reference: request.reference },
        },
      },
    );
    const redirectUrl = payment._links?.checkout?.href;
    if (!redirectUrl) throw new Error("Mollie n'a pas renvoyé de page de paiement");
    return { paymentId: payment.id, redirectUrl };
  },

  async getCheckout({ secretKey }, paymentId) {
    const payment = await providerRequest<{ status: string; amount: { value: string } }>(
      NAME,
      `${API}/payments/${encodeURIComponent(paymentId)}`,
      { headers: auth(secretKey) },
    );
    switch (payment.status) {
      case "paid":
        return { status: "paid", amount: decimalToCents(payment.amount.value) };
      case "expired":
        return { status: "expired" };
      case "canceled":
      case "failed":
        return { status: "failed" };
      default: // open, pending, authorized
        return { status: "pending" };
    }
  },

  async refund({ secretKey }, request) {
    await providerRequest(NAME, `${API}/payments/${encodeURIComponent(request.paymentId)}/refunds`, {
      headers: auth(secretKey),
      body: { amount: { currency: "EUR", value: centsToDecimalString(request.amount) } },
    });
  },
};
