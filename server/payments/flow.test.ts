/**
 * Test d'intégration du paiement en ligne, sur une vraie base PostgreSQL.
 *
 * Il ne tourne que si TEST_DATABASE_URL est défini (base jetable : elle est vidée).
 *   docker run -d --name sf-test -e POSTGRES_PASSWORD=test -p 55432:5432 postgres:16-alpine
 *   TEST_DATABASE_URL=postgresql://postgres:test@localhost:55432/postgres pnpm test
 *
 * Le prestataire (Stancer) est simulé : on vérifie toute la logique de SnackFlow
 * autour de lui (commande en attente, confirmation, abandon, remboursement).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("paiement en ligne (intégration)", () => {
  type Db = typeof import("../db");
  type Payments = typeof import("./index");
  type Orders = typeof import("../orderService");
  let db: Db;
  let payments: Payments;
  let orderService: Orders;
  let snackId: number;

  // État simulé du prestataire
  const stancer = { status: null as string | null, amount: 0, refunds: [] as Array<{ payment: string; amount: number }>, created: 0 };

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.DEPLOYMENT_MODE = "STANDALONE";
    process.env.JWT_SECRET = "secret-de-test-suffisamment-long-0123456789";
    process.env.ENCRYPTION_KEY = "cle-de-chiffrement-de-test-0123456789abcdef";
    process.env.APP_URL = "https://commande.example.com";

    // Base vide
    // PostgreSQL peut mettre quelques secondes à accepter les connexions
    const pg = (await import("pg")).default;
    for (let attempt = 1; ; attempt++) {
      const client = new pg.Client({ connectionString: DATABASE_URL });
      try {
        await client.connect();
        await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
        await client.end();
        break;
      } catch (error) {
        await client.end().catch(() => {});
        if (attempt >= 20) throw error;
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    const { prepareDatabase } = await import("../migrations");
    await prepareDatabase();
    db = await import("../db");
    payments = await import("./index");
    orderService = await import("../orderService");

    // Un restaurant, un produit, ouvert toute la journée, paiement Stancer obligatoire
    snackId = await db.createSnack({ name: "Test", slug: "test", ownerId: 1, isActive: true, maxOrdersPerSlot: 50, autoRefuseMinutes: 10 });
    const categoryId = await db.createCategory({ snackId, name: "Plats", displayOrder: 0 });
    await db.createProduct({ snackId, categoryId, name: "Burger", price: 1000, isAvailable: true, displayOrder: 0 });
    for (let day = 0; day < 7; day++) {
      await db.createOpeningHour({ snackId, dayOfWeek: day, openTime: "00:00", closeTime: "23:59", isClosed: false });
    }
    await db.updatePaymentSettings(snackId, {
      paymentProvider: "stancer",
      paymentMode: "online",
      secretKey: "stest_secretdetest123",
      publicKey: "ptest_publicdetest123",
    });
  });

  beforeEach(() => {
    Object.assign(stancer, { status: null, amount: 0, refunds: [], created: 0 });
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      const body = init.body ? JSON.parse(String(init.body)) : null;
      const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });
      if (url.endsWith("/v1/checkout/") && init.method === "POST") {
        stancer.created++;
        stancer.amount = body.amount;
        return json({ id: `paym_${stancer.created}` });
      }
      if (url.includes("/v1/checkout/paym_")) return json({ status: stancer.status, amount: stancer.amount });
      if (url.endsWith("/v1/refunds/")) {
        stancer.refunds.push(body);
        return json({ id: "refd_1" });
      }
      throw new Error(`Appel inattendu : ${url}`);
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(async () => {
    vi.unstubAllGlobals();
  });

  const placeOrder = async (email = "client@example.com") => {
    const snack = (await db.getSnackById(snackId))!;
    const pickupTime = new Date(Date.now() + 30 * 60_000);
    return orderService.createOrder(
      snack,
      { customerName: "Jean Client", customerEmail: email, pickupTime, orderType: "pickup", items: [{ productId: 1, quantity: 2 }] },
      "customer",
      "https://commande.example.com",
    );
  };

  it("crée la commande en attente de paiement, invisible en cuisine, et renvoie la page de paiement", async () => {
    const created = await placeOrder();
    expect(created.paymentUrl).toBe("https://payment.stancer.com/ptest_publicdetest123/paym_1?lang=fr");
    expect(stancer.amount).toBe(2000);

    const order = (await db.getOrderById(created.orderId))!;
    expect(order.status).toBe("awaiting_payment");
    expect(order.paymentStatus).toBe("pending");
    const kitchen = await db.getOrdersWithDetails(snackId);
    expect(kitchen.find(o => o.id === created.orderId)).toBeUndefined();
  });

  it("envoie la commande en cuisine une fois le paiement confirmé par le prestataire", async () => {
    const created = await placeOrder();
    stancer.status = "to_capture";

    const synced = await payments.syncOrderPayment(created.orderId);
    expect(synced?.status).toBe("pending");
    expect(synced?.paymentStatus).toBe("paid");
    const kitchen = await db.getOrdersWithDetails(snackId);
    expect(kitchen.find(o => o.id === created.orderId)).toBeDefined();

    // Confirmé deux fois (retour navigateur + webhook) : aucun effet de plus
    const again = await payments.syncOrderPayment(created.orderId);
    expect(again?.status).toBe("pending");
  });

  it("ne fait rien tant que le client n'a pas payé", async () => {
    const created = await placeOrder();
    stancer.status = null;
    expect((await payments.syncOrderPayment(created.orderId))?.status).toBe("awaiting_payment");
  });

  it("annule la commande si le paiement est refusé", async () => {
    const created = await placeOrder();
    stancer.status = "refused";
    const synced = await payments.syncOrderPayment(created.orderId);
    expect(synced?.status).toBe("cancelled");
    expect(synced?.paymentStatus).toBe("failed");
  });

  it("refuse une commande payée si le montant encaissé ne couvre pas le total", async () => {
    const created = await placeOrder();
    stancer.status = "captured";
    stancer.amount = 100; // le prestataire n'a encaissé que 1 €
    const synced = await payments.syncOrderPayment(created.orderId);
    expect(synced?.status).toBe("cancelled");
    expect(stancer.refunds).toEqual([{ payment: "paym_1", amount: 2000 }]);
  });

  it("rembourse un paiement arrivé après l'annulation de la commande", async () => {
    const created = await placeOrder();
    await db.cancelUnpaidOrder(created.orderId, "pending"); // délai dépassé
    stancer.status = "captured";

    const synced = await payments.syncOrderPayment(created.orderId);
    expect(synced?.status).toBe("cancelled");
    expect(synced?.paymentStatus).toBe("refunded");
    expect(stancer.refunds).toHaveLength(1);

    // Pas de second remboursement
    await payments.syncOrderPayment(created.orderId);
    expect(stancer.refunds).toHaveLength(1);
  });

  it("rembourse une seule fois une commande payée puis refusée, même en cas d'appels simultanés", async () => {
    const created = await placeOrder();
    stancer.status = "captured";
    await payments.syncOrderPayment(created.orderId);
    const paid = (await db.getOrderById(created.orderId))!;

    const outcomes = await Promise.all([payments.refundOrder(paid), payments.refundOrder(paid), payments.refundOrder(paid)]);
    expect(outcomes.filter(o => o === "refunded")).toHaveLength(1);
    expect(stancer.refunds).toEqual([{ payment: "paym_1", amount: 2000 }]);
    expect((await db.getOrderById(created.orderId))?.paymentStatus).toBe("refunded");
  });

  it("refuse automatiquement une commande payée non validée à temps, et la rembourse", async () => {
    const created = await placeOrder();
    stancer.status = "captured";
    await payments.syncOrderPayment(created.orderId);

    // La commande est arrivée en cuisine il y a 15 minutes
    const pg = (await import("pg")).default;
    const client = new pg.Client({ connectionString: DATABASE_URL, options: "-c timezone=UTC" });
    await client.connect();
    await client.query(`UPDATE orders SET "updatedAt" = now() - interval '15 minutes' WHERE id = $1`, [created.orderId]);
    await client.end();

    const stale = await db.getPendingOrdersToAutoRefuse();
    expect(stale.map(o => o.id)).toContain(created.orderId);
    const refused = await db.refusePendingOrder(created.orderId, "Délai dépassé");
    expect(refused?.status).toBe("refused");
    expect(await payments.refundOrder(refused!)).toBe("refunded");
  });

  it("peut ajouter un restaurant après celui créé avec un identifiant imposé", async () => {
    const fixedId = snackId + 40;
    await db.createSnack({ id: fixedId, name: "Premier", slug: "premier", ownerId: 1 });
    await db.syncSnackIdSequence();
    await db.syncSnackIdSequence();
    expect(await db.createSnack({ name: "Deuxième", slug: "deuxieme", ownerId: 1 })).toBe(fixedId + 1);
  });
});
