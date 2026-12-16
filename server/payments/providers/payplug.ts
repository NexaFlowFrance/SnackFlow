import { clip, providerRequest, splitName } from "../http";
import type { PaymentProvider } from "../types";

const API = "https://api.payplug.com/v1";
const NAME = "PayPlug";

const headers = (secretKey: string) => ({
  Authorization: `Bearer ${secretKey}`,
  "PayPlug-Version": "2019-08-06",
});

/**
 * PayPlug (France) : page de paiement hébergée.
 * Documentation : https://docs.payplug.com/api/apiref.html
 */
export const payplug: PaymentProvider = {
  id: "payplug",
  label: "PayPlug",
  tagline: "Prestataire français pensé pour les commerçants : CB, Apple Pay.",
  website: "https://www.payplug.com/fr",
  minAmount: 100,
  secretKeyField: {
    label: "Clé secrète",
    placeholder: "sk_live_…",
    help: "Dans votre portail PayPlug : Configuration → Accès à l'API. Utilisez la clé LIVE (ou TEST pour essayer).",
  },

  validateCredentials({ secretKey }) {
    if (secretKey.length < 20 || /\s/.test(secretKey)) return "La clé secrète PayPlug semble incomplète";
    return null;
  },

  async testCredentials({ secretKey }) {
    await providerRequest(NAME, `${API}/payments?per_page=1`, { headers: headers(secretKey) });
  },

  async createCheckout({ secretKey }, request) {
    const { firstName, lastName } = splitName(request.customerName);
    // PayPlug exige les objets billing et shipping, même partiellement remplis
    const person = {
      first_name: clip(firstName, 100),
      last_name: clip(lastName, 100),
      ...(request.customerEmail ? { email: request.customerEmail } : {}),
      language: "fr",
    };

    const payment = await providerRequest<{ id: string; hosted_payment?: { payment_url?: string } }>(
      NAME,
      `${API}/payments`,
      {
        headers: headers(secretKey),
        body: {
          amount: request.amount,
          currency: "EUR",
          billing: person,
          shipping: { ...person, delivery_type: "OTHER" },
          hosted_payment: { return_url: request.returnUrl, cancel_url: request.cancelUrl },
          ...(request.notifyUrl ? { notification_url: request.notifyUrl } : {}),
          metadata: { order_number: request.orderNumber, reference: request.reference },
        },
      },
    );
    const redirectUrl = payment.hosted_payment?.payment_url;
    if (!redirectUrl) throw new Error("PayPlug n'a pas renvoyé de page de paiement");
    return { paymentId: payment.id, redirectUrl };
  },

  async getCheckout({ secretKey }, paymentId) {
    const payment = await providerRequest<{ is_paid: boolean; amount: number; failure: unknown | null }>(
      NAME,
      `${API}/payments/${encodeURIComponent(paymentId)}`,
      { headers: headers(secretKey) },
    );
    if (payment.is_paid) return { status: "paid", amount: payment.amount };
    if (payment.failure) return { status: "failed" };
    return { status: "pending" };
  },

  async refund({ secretKey }, request) {
    await providerRequest(NAME, `${API}/payments/${encodeURIComponent(request.paymentId)}/refunds`, {
      headers: headers(secretKey),
      body: { amount: request.amount },
    });
  },
};
