import { basicAuth, clip, providerRequest } from "../http";
import type { PaymentProvider } from "../types";

const API = "https://api.stancer.com/v1";
const NAME = "Stancer";

/** Statuts Stancer pour lesquels l'argent est acquis (capture demandée ou faite). */
const PAID_STATUSES = new Set(["to_capture", "capture_sent", "captured"]);
const FAILED_STATUSES = new Set(["refused", "failed", "canceled", "disputed"]);

/**
 * Stancer (France) : page de paiement hébergée.
 * Documentation : https://www.stancer.com/documentation/fr/api/
 *
 * Remarque : l'adresse de retour doit être en HTTPS, le paiement en ligne
 * Stancer nécessite donc un site servi en HTTPS.
 */
export const stancer: PaymentProvider = {
  id: "stancer",
  label: "Stancer",
  tagline: "Prestataire français, frais réduits, CB / Visa / Mastercard.",
  website: "https://www.stancer.com",
  minAmount: 50,
  secretKeyField: {
    label: "Clé secrète",
    placeholder: "sprod_…",
    help: "Dans votre espace Stancer : Développeurs → Clés API. Commence par sprod_ (ou stest_ en mode test).",
  },
  publicKeyField: {
    label: "Clé publique",
    placeholder: "pprod_…",
    help: "Affichée au même endroit. Commence par pprod_ (ou ptest_ en mode test).",
  },

  validateCredentials({ secretKey, publicKey }) {
    if (!/^s(test|prod)_\w+$/.test(secretKey)) return "La clé secrète Stancer doit commencer par sprod_ ou stest_";
    if (!publicKey || !/^p(test|prod)_\w+$/.test(publicKey)) return "La clé publique Stancer doit commencer par pprod_ ou ptest_";
    if (secretKey.startsWith("stest_") !== publicKey.startsWith("ptest_")) {
      return "Les deux clés Stancer doivent être du même mode (test ou production)";
    }
    return null;
  },

  async testCredentials({ secretKey }) {
    await providerRequest(NAME, `${API}/checkout/?limit=1`, { headers: { Authorization: basicAuth(secretKey) } });
  },

  async createCheckout({ secretKey, publicKey }, request) {
    const payment = await providerRequest<{ id: string }>(NAME, `${API}/checkout/`, {
      headers: { Authorization: basicAuth(secretKey) },
      body: {
        amount: request.amount,
        currency: "eur",
        description: clip(request.description, 64),
        order_id: clip(request.orderNumber, 36),
        unique_id: clip(request.reference, 36),
        return_url: request.returnUrl,
        capture: true,
      },
    });
    return {
      paymentId: payment.id,
      redirectUrl: `https://payment.stancer.com/${publicKey}/${payment.id}?lang=fr`,
    };
  },

  async getCheckout({ secretKey }, paymentId) {
    const payment = await providerRequest<{ status?: string | null; amount?: number }>(
      NAME,
      `${API}/checkout/${encodeURIComponent(paymentId)}`,
      { headers: { Authorization: basicAuth(secretKey) } },
    );
    const status = payment.status ?? "";
    if (PAID_STATUSES.has(status)) return { status: "paid", amount: payment.amount };
    if (status === "expired") return { status: "expired" };
    if (FAILED_STATUSES.has(status)) return { status: "failed" };
    return { status: "pending" };
  },

  async refund({ secretKey }, request) {
    await providerRequest(NAME, `${API}/refunds/`, {
      headers: { Authorization: basicAuth(secretKey) },
      body: { payment: request.paymentId, amount: request.amount },
    });
  },
};
