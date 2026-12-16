import { clip, decimalToCents, providerRequest } from "../http";
import type { PaymentProvider } from "../types";

const API = "https://api.sumup.com";
const NAME = "SumUp";

const auth = (secretKey: string) => ({ Authorization: `Bearer ${secretKey}` });

type SumUpCheckout = {
  id: string;
  status: "PENDING" | "PAID" | "FAILED" | "EXPIRED";
  amount: number;
  hosted_checkout_url?: string;
  transaction_id?: string;
  transactions?: Array<{ id: string; status: string }>;
};

/**
 * SumUp : paiement en ligne avec page hébergée (Hosted Checkout).
 * Documentation : https://developer.sumup.com/online-payments/checkouts/hosted-checkout
 *
 * Attention aux unités : SumUp attend des euros à la création du paiement,
 * mais des centimes pour un remboursement.
 */
export const sumup: PaymentProvider = {
  id: "sumup",
  label: "SumUp",
  tagline: "Pratique si vous avez déjà un terminal SumUp : même compte, mêmes virements.",
  website: "https://www.sumup.com/fr-fr/",
  minAmount: 100,
  secretKeyField: {
    label: "Clé API",
    placeholder: "sup_sk_…",
    help: "Sur me.sumup.com : Paramètres → Pour les développeurs → Clés API → Créer une clé.",
  },
  publicKeyField: {
    label: "Code marchand",
    placeholder: "MXXXXXXX",
    help: "Votre identifiant marchand SumUp (lettres et chiffres), visible dans votre profil SumUp.",
  },

  validateCredentials({ secretKey, publicKey }) {
    if (secretKey.length < 20 || /\s/.test(secretKey)) return "La clé API SumUp semble incomplète";
    if (!publicKey || !/^[A-Z0-9]{6,12}$/.test(publicKey)) return "Le code marchand SumUp est composé de lettres majuscules et de chiffres";
    return null;
  },

  async testCredentials({ secretKey, publicKey }) {
    const profile = await providerRequest<{ merchant_profile?: { merchant_code?: string } }>(NAME, `${API}/v0.1/me`, {
      headers: auth(secretKey),
    });
    const code = profile?.merchant_profile?.merchant_code;
    if (code && publicKey && code !== publicKey) {
      throw new Error(`Le code marchand ne correspond pas à cette clé (attendu : ${code})`);
    }
  },

  async createCheckout({ secretKey, publicKey }, request) {
    const checkout = await providerRequest<SumUpCheckout>(NAME, `${API}/v0.1/checkouts`, {
      headers: auth(secretKey),
      body: {
        checkout_reference: clip(request.reference, 64),
        amount: request.amount / 100, // en euros
        currency: "EUR",
        merchant_code: publicKey,
        description: clip(request.description, 255),
        redirect_url: request.returnUrl,
        ...(request.notifyUrl ? { return_url: request.notifyUrl } : {}),
        hosted_checkout: { enabled: true },
      },
    });
    if (!checkout.hosted_checkout_url) throw new Error("SumUp n'a pas renvoyé de page de paiement");
    return { paymentId: checkout.id, redirectUrl: checkout.hosted_checkout_url };
  },

  async getCheckout({ secretKey }, paymentId) {
    const checkout = await providerRequest<SumUpCheckout>(
      NAME,
      `${API}/v0.1/checkouts/${encodeURIComponent(paymentId)}`,
      { headers: auth(secretKey) },
    );
    switch (checkout.status) {
      case "PAID": {
        const paymentRef =
          checkout.transaction_id ?? checkout.transactions?.find(t => t.status === "SUCCESSFUL")?.id;
        return { status: "paid", amount: decimalToCents(checkout.amount), paymentRef };
      }
      case "FAILED":
        return { status: "failed" };
      case "EXPIRED":
        return { status: "expired" };
      default:
        return { status: "pending" };
    }
  },

  async refund({ secretKey, publicKey }, request) {
    if (!request.paymentRef) throw new Error("Référence de transaction SumUp manquante");
    await providerRequest(
      NAME,
      `${API}/v1.0/merchants/${encodeURIComponent(publicKey ?? "")}/payments/${encodeURIComponent(request.paymentRef)}/refunds`,
      { headers: auth(secretKey), body: { amount: request.amount } }, // en centimes
    );
  },
};
