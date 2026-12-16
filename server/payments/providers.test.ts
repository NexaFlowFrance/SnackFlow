import { afterEach, describe, expect, it, vi } from "vitest";
import { isPublicHttpsUrl, listProviders } from "./index";
import { mollie } from "./providers/mollie";
import { payplug } from "./providers/payplug";
import { stancer } from "./providers/stancer";
import { stripe } from "./providers/stripe";
import { sumup } from "./providers/sumup";
import type { CheckoutRequest } from "./types";

/**
 * Ces tests vérifient, sans contacter les prestataires, que chaque connecteur
 * envoie la bonne requête (adresse, authentification, montant dans la bonne unité)
 * et interprète correctement les réponses.
 */

type Call = { url: string; method: string; headers: Record<string, string>; body: any; rawBody?: string };

function mockFetch(responses: Array<{ status?: number; json: unknown }>) {
  const calls: Call[] = [];
  let index = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const rawBody = typeof init.body === "string" ? init.body : undefined;
    const headers = init.headers as Record<string, string>;
    let body: any = undefined;
    if (rawBody !== undefined) {
      body = headers["Content-Type"] === "application/json" ? JSON.parse(rawBody) : Object.fromEntries(new URLSearchParams(rawBody));
    }
    calls.push({ url, method: init.method ?? "GET", headers, body, rawBody });
    const response = responses[Math.min(index++, responses.length - 1)];
    return new Response(JSON.stringify(response.json), { status: response.status ?? 200 });
  });
  return calls;
}

const request: CheckoutRequest = {
  amount: 1990,
  orderNumber: "JEDU0001",
  reference: "42-JEDU0001",
  description: "Commande JEDU0001 - Le Comptoir",
  customerName: "Jean Dupont",
  customerEmail: "jean@example.com",
  returnUrl: "https://resto.example/paiement/retour?commande=JEDU0001",
  cancelUrl: "https://resto.example/paiement/retour?commande=JEDU0001&annule=1",
  notifyUrl: "https://resto.example/api/payments/notify/42/abc",
};

afterEach(() => vi.unstubAllGlobals());

describe("Stancer", () => {
  const credentials = { secretKey: "stest_abcdefghij", publicKey: "ptest_klmnopqrst" };

  it("crée un paiement en centimes et renvoie la page hébergée", async () => {
    const calls = mockFetch([{ json: { id: "paym_123" } }]);
    const session = await stancer.createCheckout(credentials, request);

    expect(calls[0].url).toBe("https://api.stancer.com/v1/checkout/");
    expect(calls[0].headers.Authorization).toBe(`Basic ${Buffer.from("stest_abcdefghij:").toString("base64")}`);
    expect(calls[0].body).toMatchObject({ amount: 1990, currency: "eur", order_id: "JEDU0001", capture: true, return_url: request.returnUrl });
    expect(calls[0].body.description.length).toBeLessThanOrEqual(64);
    expect(session).toEqual({ paymentId: "paym_123", redirectUrl: "https://payment.stancer.com/ptest_klmnopqrst/paym_123?lang=fr" });
  });

  it("ne considère payé qu'un paiement capturé ou en cours de capture", async () => {
    const statuses: Array<[string | null, string]> = [
      [null, "pending"], ["authorized", "pending"], ["to_capture", "paid"], ["capture_sent", "paid"],
      ["captured", "paid"], ["refused", "failed"], ["failed", "failed"], ["canceled", "failed"], ["expired", "expired"],
    ];
    for (const [status, expected] of statuses) {
      mockFetch([{ json: { status, amount: 1990 } }]);
      expect((await stancer.getCheckout(credentials, "paym_123")).status).toBe(expected);
    }
  });

  it("rembourse via /refunds avec le montant en centimes", async () => {
    const calls = mockFetch([{ json: { id: "refd_1" } }]);
    await stancer.refund(credentials, { paymentId: "paym_123", amount: 1990 });
    expect(calls[0].url).toBe("https://api.stancer.com/v1/refunds/");
    expect(calls[0].body).toEqual({ payment: "paym_123", amount: 1990 });
  });

  it("vérifie le format et la cohérence des clés", () => {
    expect(stancer.validateCredentials(credentials)).toBeNull();
    expect(stancer.validateCredentials({ secretKey: "sk_live_x", publicKey: "ptest_x" })).toMatch(/sprod_/);
    expect(stancer.validateCredentials({ secretKey: "stest_abc", publicKey: null })).toMatch(/publique/);
    expect(stancer.validateCredentials({ secretKey: "sprod_abc", publicKey: "ptest_abc" })).toMatch(/même mode/);
  });
});

describe("Stripe", () => {
  const credentials = { secretKey: "sk_test_abcdefghij" };

  it("ouvre une session Checkout en formulaire encodé, montant en centimes", async () => {
    const calls = mockFetch([{ json: { id: "cs_test_1", url: "https://checkout.stripe.com/c/pay/cs_test_1" } }]);
    const session = await stripe.createCheckout(credentials, request);

    expect(calls[0].url).toBe("https://api.stripe.com/v1/checkout/sessions");
    expect(calls[0].headers.Authorization).toBe("Bearer sk_test_abcdefghij");
    expect(calls[0].headers["Content-Type"]).toBe("application/x-www-form-urlencoded");
    expect(calls[0].body).toMatchObject({
      mode: "payment",
      success_url: request.returnUrl,
      cancel_url: request.cancelUrl,
      "line_items[0][price_data][unit_amount]": "1990",
      "line_items[0][price_data][currency]": "eur",
      "line_items[0][quantity]": "1",
      customer_email: "jean@example.com",
    });
    expect(session.redirectUrl).toBe("https://checkout.stripe.com/c/pay/cs_test_1");
  });

  it("lit l'état de la session et garde la référence du paiement pour le remboursement", async () => {
    mockFetch([{ json: { status: "complete", payment_status: "paid", amount_total: 1990, payment_intent: "pi_1" } }]);
    expect(await stripe.getCheckout(credentials, "cs_test_1")).toEqual({ status: "paid", amount: 1990, paymentRef: "pi_1" });

    mockFetch([{ json: { status: "expired", payment_status: "unpaid", amount_total: 1990, payment_intent: null } }]);
    expect((await stripe.getCheckout(credentials, "cs_test_1")).status).toBe("expired");

    mockFetch([{ json: { status: "open", payment_status: "unpaid", amount_total: 1990, payment_intent: null } }]);
    expect((await stripe.getCheckout(credentials, "cs_test_1")).status).toBe("pending");
  });

  it("rembourse le payment_intent", async () => {
    const calls = mockFetch([{ json: { id: "re_1" } }]);
    await stripe.refund(credentials, { paymentId: "cs_test_1", paymentRef: "pi_1", amount: 1990 });
    expect(calls[0].url).toBe("https://api.stripe.com/v1/refunds");
    expect(calls[0].body).toEqual({ payment_intent: "pi_1", amount: "1990" });
  });

  it("renvoie un message clair et sans clé quand la clé est refusée", async () => {
    mockFetch([{ status: 401, json: { error: { message: "Invalid API Key provided: sk_test_****ghij" } } }]);
    await expect(stripe.testCredentials(credentials)).rejects.toThrow("Stripe a refusé la clé");
  });
});

describe("Mollie", () => {
  const credentials = { secretKey: "test_abcdefghij" };

  it("crée un paiement avec un montant décimal en texte", async () => {
    const calls = mockFetch([{ json: { id: "tr_1", _links: { checkout: { href: "https://www.mollie.com/checkout/tr_1" } } } }]);
    const session = await mollie.createCheckout(credentials, request);

    expect(calls[0].url).toBe("https://api.mollie.com/v2/payments");
    expect(calls[0].body.amount).toEqual({ currency: "EUR", value: "19.90" });
    expect(calls[0].body.redirectUrl).toBe(request.returnUrl);
    expect(calls[0].body.webhookUrl).toBe(request.notifyUrl);
    expect(session).toEqual({ paymentId: "tr_1", redirectUrl: "https://www.mollie.com/checkout/tr_1" });
  });

  it("n'envoie pas de webhook quand le site n'est pas joignable publiquement", async () => {
    const calls = mockFetch([{ json: { id: "tr_1", _links: { checkout: { href: "https://x" } } } }]);
    await mollie.createCheckout(credentials, { ...request, notifyUrl: undefined });
    expect(calls[0].body).not.toHaveProperty("webhookUrl");
  });

  it("convertit le montant payé en centimes sans erreur d'arrondi", async () => {
    mockFetch([{ json: { status: "paid", amount: { value: "19.90", currency: "EUR" } } }]);
    expect(await mollie.getCheckout(credentials, "tr_1")).toEqual({ status: "paid", amount: 1990 });
  });

  it("interprète les autres statuts", async () => {
    for (const [status, expected] of [["open", "pending"], ["pending", "pending"], ["canceled", "failed"], ["failed", "failed"], ["expired", "expired"]]) {
      mockFetch([{ json: { status, amount: { value: "19.90" } } }]);
      expect((await mollie.getCheckout(credentials, "tr_1")).status).toBe(expected);
    }
  });

  it("rembourse avec un montant décimal", async () => {
    const calls = mockFetch([{ json: { id: "re_1" } }]);
    await mollie.refund(credentials, { paymentId: "tr_1", amount: 1990 });
    expect(calls[0].url).toBe("https://api.mollie.com/v2/payments/tr_1/refunds");
    expect(calls[0].body).toEqual({ amount: { currency: "EUR", value: "19.90" } });
  });
});

describe("PayPlug", () => {
  const credentials = { secretKey: "sk_test_abcdefghijklmnopqrstuvwxyz" };

  it("crée un paiement hébergé avec l'en-tête de version et les objets exigés", async () => {
    const calls = mockFetch([{ json: { id: "pay_1", hosted_payment: { payment_url: "https://secure.payplug.com/pay/test/1" } } }]);
    const session = await payplug.createCheckout(credentials, request);

    expect(calls[0].url).toBe("https://api.payplug.com/v1/payments");
    expect(calls[0].headers["PayPlug-Version"]).toBe("2019-08-06");
    expect(calls[0].body).toMatchObject({
      amount: 1990,
      currency: "EUR",
      billing: { first_name: "Jean", last_name: "Dupont", email: "jean@example.com" },
      hosted_payment: { return_url: request.returnUrl, cancel_url: request.cancelUrl },
      notification_url: request.notifyUrl,
    });
    expect(calls[0].body.shipping).toBeDefined();
    expect(session.redirectUrl).toBe("https://secure.payplug.com/pay/test/1");
  });

  it("lit is_paid et failure", async () => {
    mockFetch([{ json: { is_paid: true, amount: 1990, failure: null } }]);
    expect(await payplug.getCheckout(credentials, "pay_1")).toEqual({ status: "paid", amount: 1990 });
    mockFetch([{ json: { is_paid: false, amount: 1990, failure: { code: "card_declined" } } }]);
    expect((await payplug.getCheckout(credentials, "pay_1")).status).toBe("failed");
    mockFetch([{ json: { is_paid: false, amount: 1990, failure: null } }]);
    expect((await payplug.getCheckout(credentials, "pay_1")).status).toBe("pending");
  });

  it("rembourse en centimes", async () => {
    const calls = mockFetch([{ json: { id: "re_1" } }]);
    await payplug.refund(credentials, { paymentId: "pay_1", amount: 1990 });
    expect(calls[0].url).toBe("https://api.payplug.com/v1/payments/pay_1/refunds");
    expect(calls[0].body).toEqual({ amount: 1990 });
  });
});

describe("SumUp", () => {
  const credentials = { secretKey: "sup_sk_abcdefghijklmnopqrstuvwxyz", publicKey: "MCABC123" };

  it("crée le paiement en EUROS (et non en centimes) avec la page hébergée", async () => {
    const calls = mockFetch([{ json: { id: "chk_1", status: "PENDING", amount: 19.9, hosted_checkout_url: "https://checkout.sumup.com/pay/chk_1" } }]);
    const session = await sumup.createCheckout(credentials, request);

    expect(calls[0].url).toBe("https://api.sumup.com/v0.1/checkouts");
    expect(calls[0].body).toMatchObject({
      amount: 19.9,
      currency: "EUR",
      merchant_code: "MCABC123",
      checkout_reference: "42-JEDU0001",
      redirect_url: request.returnUrl,
      hosted_checkout: { enabled: true },
    });
    expect(session).toEqual({ paymentId: "chk_1", redirectUrl: "https://checkout.sumup.com/pay/chk_1" });
  });

  it("reconvertit le montant payé en centimes et garde l'identifiant de transaction", async () => {
    mockFetch([{ json: { id: "chk_1", status: "PAID", amount: 19.9, transaction_id: "txn-uuid" } }]);
    expect(await sumup.getCheckout(credentials, "chk_1")).toEqual({ status: "paid", amount: 1990, paymentRef: "txn-uuid" });

    mockFetch([{ json: { id: "chk_1", status: "PAID", amount: 19.9, transactions: [{ id: "t-fail", status: "FAILED" }, { id: "t-ok", status: "SUCCESSFUL" }] } }]);
    expect((await sumup.getCheckout(credentials, "chk_1")).paymentRef).toBe("t-ok");
  });

  it("rembourse en CENTIMES sur la transaction du marchand", async () => {
    const calls = mockFetch([{ json: {} }]);
    await sumup.refund(credentials, { paymentId: "chk_1", paymentRef: "txn-uuid", amount: 1990 });
    expect(calls[0].url).toBe("https://api.sumup.com/v1.0/merchants/MCABC123/payments/txn-uuid/refunds");
    expect(calls[0].body).toEqual({ amount: 1990 });
  });

  it("signale un code marchand qui ne correspond pas à la clé", async () => {
    mockFetch([{ json: { merchant_profile: { merchant_code: "MCOTHER1" } } }]);
    await expect(sumup.testCredentials(credentials)).rejects.toThrow(/MCOTHER1/);
  });
});

describe("service de paiement", () => {
  it("ne propose un webhook que pour une adresse HTTPS publique", () => {
    expect(isPublicHttpsUrl("https://commande.mon-snack.fr/api/x")).toBe(true);
    for (const url of ["http://commande.mon-snack.fr/x", "https://localhost:3000/x", "https://192.168.1.10/x", "https://10.0.0.5/x", "https://snack.local/x", "pas une url"]) {
      expect(isPublicHttpsUrl(url)).toBe(false);
    }
  });

  it("décrit les prestataires sans jamais exposer de fonction ni de clé", () => {
    const providers = listProviders();
    expect(providers.map(p => p.id).sort()).toEqual(["mollie", "payplug", "stancer", "stripe", "sumup"]);
    for (const provider of providers) {
      expect(Object.values(provider).some(value => typeof value === "function")).toBe(false);
      expect(provider.secretKeyField.label).toBeTruthy();
    }
  });
});
