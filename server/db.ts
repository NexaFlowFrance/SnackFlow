import { eq, and, desc, asc, sql, count, max, sum, isNotNull, ne, gte, lte, lt, between, inArray, notInArray, or, ilike } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import {
  InsertUser, users,
  snacks, InsertSnack, Snack,
  categories, InsertCategory, Category,
  products, InsertProduct, Product,
  orders, InsertOrder, Order,
  orderItems, InsertOrderItem, OrderItem,
  openingHours, InsertOpeningHour, OpeningHour,
  supplements, InsertSupplement, Supplement,
  productSupplements, InsertProductSupplement, ProductSupplement,
  orderItemSupplements, InsertOrderItemSupplement, OrderItemSupplement,
  productVariants, InsertProductVariant, ProductVariant,
  promoCodes, promoCodeUsage, marketingOptOuts, emailConfigs,
} from "../drizzle/schema";
import { ENV } from './_core/env';
import type { TrpcContext } from './_core/context';
import { encrypt, decrypt } from './encryption';

/**
 * Statuts qui ne comptent ni dans le chiffre d'affaires ni dans les statistiques :
 * commande refusée, paiement en ligne abandonné, paiement en ligne pas encore confirmé.
 */
export const UNCOUNTED_ORDER_STATUSES = ["refused", "cancelled", "awaiting_payment"];
const countedOrder = notInArray(orders.status, UNCOUNTED_ORDER_STATUSES);
/** Statuts jamais affichés en cuisine (le client n'a pas encore payé, ou a abandonné). */
export const HIDDEN_ORDER_STATUSES = ["awaiting_payment", "cancelled"];

/**
 * Date de création à l'heure du restaurant (variable TZ), pour regrouper par heure ou par jour.
 * Les dates sont stockées en UTC : sans cette conversion, midi s'afficherait à 11 h ou 10 h.
 */
export function localCreatedAt() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const safeZone = /^[A-Za-z0-9_+\-/]+$/.test(zone) ? zone : "UTC";
  return sql`(${orders.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE ${sql.raw(`'${safeZone}'`)})`;
}

/** Coût bcrypt utilisé pour tous les mots de passe. */
const BCRYPT_COST = 12;

let _db: ReturnType<typeof drizzle> | null = null;
let _pool: pg.Pool | null = null;

export async function getDb() {
  if (!_db) {
    try {
      const connectionString = process.env.DATABASE_URL || "postgresql://snackflow:snackflow@localhost:5432/snackflow";
      _pool = new pg.Pool({
        connectionString,
        // Les dates sont stockées sans fuseau, en heure UTC (c'est ainsi que Drizzle les lit
        // et les écrit). La session doit donc être en UTC, pour que now() et les valeurs par
        // défaut des colonnes le soient aussi. L'heure locale du restaurant (variable TZ)
        // ne sert qu'aux calculs faits par l'application (horaires, créneaux).
        options: "-c timezone=UTC",
        max: parseInt(process.env.DB_POOL_MAX || '20', 10),
        idleTimeoutMillis: parseInt(process.env.DB_POOL_IDLE_TIMEOUT || '30000', 10),
        connectionTimeoutMillis: parseInt(process.env.DB_POOL_CONNECTION_TIMEOUT || '5000', 10),
      });
      _db = drizzle(_pool);
      console.log(`[Database] Connected to PostgreSQL (pool max: ${process.env.DB_POOL_MAX || '20'})`);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// ============================================================================
// DEPLOYMENT MODE HELPERS
// ============================================================================

/**
 * Récupère le restaurant courant selon le mode de déploiement
 * - MULTI : celui du compte connecté (ctx.user.snackId)
 * - Standalone : restaurant fixe (STATIC_RESTAURANT_ID)
 */
export async function getCurrentRestaurant(ctx: TrpcContext): Promise<Snack> {
  if (isStandaloneMode()) {
    const restaurantId = parseInt(process.env.STATIC_RESTAURANT_ID || '1');
    const db = await getDb();
    if (!db) throw new Error('Database not available');

    const restaurant = await db
      .select()
      .from(snacks)
      .where(eq(snacks.id, restaurantId))
      .limit(1);

    if (restaurant.length === 0) {
      throw new Error('Restaurant not found');
    }
    return restaurant[0];
  }

  // Multi-établissements : le restaurant est celui du compte connecté
  if (!ctx.user?.snackId) {
    throw new Error('No restaurant associated with user');
  }

  const db = await getDb();
  if (!db) throw new Error('Database not available');

  const restaurant = await db
    .select()
    .from(snacks)
    .where(eq(snacks.id, ctx.user.snackId))
    .limit(1);

  if (restaurant.length === 0) {
    throw new Error('Restaurant not found');
  }
  return restaurant[0];
}

/**
 * Récupère l'ID du restaurant courant
 */
export async function getCurrentRestaurantId(ctx: TrpcContext): Promise<number> {
  const restaurant = await getCurrentRestaurant(ctx);
  return restaurant.id;
}

/**
 * Mode de déploiement.
 * - STANDALONE (défaut) : un seul restaurant sur cette installation.
 * - MULTI : plusieurs restaurants, gérés par un super-administrateur.
 *   (« SAAS » reste accepté comme alias pour les installations existantes.)
 */
export function isStandaloneMode(): boolean {
  const mode = (process.env.DEPLOYMENT_MODE || "STANDALONE").trim().toUpperCase();
  return mode !== "MULTI" && mode !== "SAAS";
}

/** Vrai en mode multi-établissements. */
export function isMultiMode(): boolean {
  return !isStandaloneMode();
}

/**
 * Ensure the Master Admin user exists at server startup.
 * Uses MASTER_ADMIN_EMAIL from env. Creates the user with a default password
 * if no user with that email exists yet.
 */
export async function ensureMasterAdmin(): Promise<void> {
  const db = await getDb();
  if (!db) return;

  const masterEmail = (process.env.MASTER_ADMIN_EMAIL ?? "admin@snackflow.com").trim();
  if (!masterEmail) return;

  let existing: any[];
  try {
    existing = await db
      .select()
      .from(users)
      .where(eq(users.email, masterEmail))
      .limit(1);
  } catch (err) {
    console.warn(`[MasterAdmin] DB not reachable, skipping master admin check`);
    return;
  }

  if (existing.length > 0) {
    // Ensure role is admin
    if (existing[0].role !== "admin") {
      await db.update(users).set({ role: "admin", updatedAt: new Date() }).where(eq(users.id, existing[0].id));
      console.log(`[MasterAdmin] Promoted ${masterEmail} to admin role`);
    }
    return;
  }

  // Create the master admin with default password
  const bcrypt = await import("bcryptjs");
  // Jamais de mot de passe par défaut connu : s'il n'est pas fourni, on en génère un
  // aléatoire, affiché une seule fois dans les journaux du serveur.
  const { randomBytes } = await import("crypto");
  const generated = !process.env.MASTER_ADMIN_PASSWORD;
  const initialPassword = process.env.MASTER_ADMIN_PASSWORD || randomBytes(12).toString("base64url");
  const hashedPassword = await bcrypt.hash(initialPassword, BCRYPT_COST);

  await db.insert(users).values({
    email: masterEmail,
    password: hashedPassword,
    name: "Administrateur",
    loginMethod: "local",
    role: "admin",
    openId: `local:${masterEmail}`,
    twoFactorEnabled: false,
    failedLoginAttempts: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  });

  console.log(`[MasterAdmin] Created master admin user: ${masterEmail}`);
  if (generated) {
    console.log(`[MasterAdmin] MASTER_ADMIN_PASSWORD absent : mot de passe initial généré → ${initialPassword}`);
    console.log(`[MasterAdmin] Notez-le puis changez-le dans « Mon compte ».`);
  }
}

/**
 * Recale le compteur d'identifiants des restaurants. En mode STANDALONE, le restaurant est
 * créé avec un identifiant imposé : sans cela, en ajouter un après le passage en mode MULTI
 * échouerait. Le compteur ne recule jamais.
 */
export async function syncSnackIdSequence(): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.execute(sql`
    SELECT setval('snacks_id_seq', highest.id) FROM (SELECT max(id) AS id FROM snacks) highest, snacks_id_seq seq
    WHERE highest.id IS NOT NULL AND (highest.id > seq.last_value OR NOT seq.is_called)`);
}

/**
 * Initialise le restaurant standalone au premier démarrage
 * Crée le restaurant avec l'ID spécifié dans STATIC_RESTAURANT_ID s'il n'existe pas
 */
export async function initializeStandaloneRestaurant(): Promise<void> {
  if (!isStandaloneMode()) {
    return;
  }

  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const restaurantId = parseInt(process.env.STATIC_RESTAURANT_ID || '1');

  // Vérifier si le restaurant existe déjà
  const existing = await db
    .select()
    .from(snacks)
    .where(eq(snacks.id, restaurantId))
    .limit(1);

  if (existing.length === 0) {
    console.log(`[Standalone] Creating initial restaurant with ID ${restaurantId}...`);

    // Créer le restaurant avec des valeurs par défaut
    await db.insert(snacks).values({
      id: restaurantId,
      ownerId: 1, // Owner par défaut (l'utilisateur admin créé par init-db)
      name: "", // Sera configuré via la page de setup
      slug: "", // Sera configuré via la page de setup
      description: null,
      logoUrl: null,
      address: null,
      phone: null,
      email: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      maxOrdersPerSlot: 5,
      isActive: true,
    });

    console.log(`[Standalone] Restaurant with ID ${restaurantId} created successfully`);
  } else {
    console.log(`[Standalone] Restaurant with ID ${restaurantId} already exists`);
  }
}

// ============================================================================
// USER OPERATIONS
// ============================================================================

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUsersBySnackId(snackId: number) {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(users).where(eq(users.snackId, snackId));
}

export async function updateUserSnack(userId: number, snackId: number | null) {
  const db = await getDb();
  if (!db) return;

  await db.update(users).set({ snackId }).where(eq(users.id, userId));
}

export async function updateUserLastSignIn(userId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;

  await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, userId));
}

// ── Login lockout helpers ─────────────────────────────────────────────────

/**
 * Record a failed login attempt. Returns the new failed attempt count.
 */
export async function recordFailedLogin(userId: number): Promise<number> {
  const db = await getDb();
  if (!db) return 0;

  const result = await db
    .update(users)
    .set({
      failedLoginAttempts: sql`"failedLoginAttempts" + 1`,
      lastFailedLogin: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId))
    .returning({ failedLoginAttempts: users.failedLoginAttempts });

  return result[0]?.failedLoginAttempts ?? 0;
}

/**
 * Lock an account until a given time.
 */
export async function lockAccount(userId: number, until: Date): Promise<void> {
  const db = await getDb();
  if (!db) return;

  await db
    .update(users)
    .set({ lockedUntil: until, updatedAt: new Date() })
    .where(eq(users.id, userId));
}

/**
 * Reset lockout counters on successful login.
 */
export async function resetLoginLockout(userId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;

  await db
    .update(users)
    .set({
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastFailedLogin: null,
      lastSignedIn: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

// ============================================================================
// SNACK OPERATIONS
// ============================================================================

export async function createSnack(snack: InsertSnack): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(snacks).values({
    ...snack,
    createdAt: new Date(),
    updatedAt: new Date(),
  }).returning({ id: snacks.id });

  return result[0]?.id;
}

export async function getSnackById(id: number): Promise<Snack | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(snacks).where(eq(snacks.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getSnackBySlug(slug: string): Promise<Snack | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(snacks).where(eq(snacks.slug, slug)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getAllSnacks(): Promise<Snack[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(snacks).where(eq(snacks.isActive, true));
}

export async function getSnacksByOwnerId(ownerId: number): Promise<Snack[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(snacks).where(eq(snacks.ownerId, ownerId));
}

export async function updateSnack(id: number, data: Partial<InsertSnack>): Promise<void> {
  const db = await getDb();
  if (!db) return;

  await db.update(snacks).set({
    ...data,
    updatedAt: new Date(),
  }).where(eq(snacks.id, id));
}

/**
 * Enregistre la configuration de paiement en ligne d'un restaurant.
 * La clé secrète est chiffrée (AES-256-GCM) et n'est jamais renvoyée au navigateur.
 * `secretKey` undefined = conserver la clé déjà enregistrée.
 */
export async function updatePaymentSettings(id: number, data: {
  paymentProvider: string;
  paymentMode: string;
  secretKey?: string;
  publicKey?: string | null;
}): Promise<void> {
  const db = await getDb();
  if (!db) return;

  const update: Partial<InsertSnack> = {
    paymentProvider: data.paymentProvider,
    paymentMode: data.paymentMode,
    updatedAt: new Date(),
  };
  if (data.publicKey !== undefined) update.paymentPublicKey = data.publicKey || null;
  if (data.secretKey !== undefined) update.paymentSecretKey = data.secretKey ? encrypt(data.secretKey) : null;
  if (data.paymentProvider === "none") {
    update.paymentSecretKey = null;
    update.paymentPublicKey = null;
    update.paymentMode = "onsite";
  }

  await db.update(snacks).set(update).where(eq(snacks.id, id));
}

/**
 * Clé secrète du prestataire de paiement, déchiffrée (usage serveur uniquement).
 */
export async function getDecryptedPaymentSecretKey(snackId: number): Promise<string | null> {
  const db = await getDb();
  if (!db) return null;

  const result = await db.select({ key: snacks.paymentSecretKey })
    .from(snacks).where(eq(snacks.id, snackId)).limit(1);
  const raw = result[0]?.key;
  if (!raw) return null;

  try {
    return decrypt(raw);
  } catch {
    // Clé reprise d'une ancienne installation, enregistrée avant le chiffrement
    if (/^s(test|prod)_\w+$/.test(raw)) return raw;
    console.error(`[Payment] Clé de paiement illisible pour le restaurant ${snackId} (ENCRYPTION_KEY modifiée ?)`);
    return null;
  }
}

/** Le paiement en ligne est-il réellement utilisable pour ce restaurant ? */
export function isOnlinePaymentReady(snack: Pick<Snack, "paymentProvider" | "paymentSecretKey" | "paymentMode">): boolean {
  return snack.paymentProvider !== "none" && !!snack.paymentSecretKey && snack.paymentMode !== "onsite";
}

/**
 * Supprime les champs sensibles d'un objet snack avant envoi au frontend.
 */
export function sanitizeSnackForClient(snack: Snack) {
  const { paymentSecretKey, ...safe } = snack;
  return {
    ...safe,
    paymentKeyConfigured: !!paymentSecretKey,
    onlinePaymentAvailable: isOnlinePaymentReady(snack),
  };
}

// ============================================================================
// CATEGORY OPERATIONS
// ============================================================================

export async function createCategory(category: InsertCategory) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(categories).values(category).returning({ id: categories.id });
  return result[0].id;
}

export async function getCategoriesBySnackId(snackId: number): Promise<Category[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(categories)
    .where(eq(categories.snackId, snackId))
    .orderBy(categories.displayOrder, categories.name);
}

export async function getCategoryById(id: number): Promise<Category | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function updateCategory(id: number, data: Partial<InsertCategory>) {
  const db = await getDb();
  if (!db) return;

  await db.update(categories).set(data).where(eq(categories.id, id));
}

export async function deleteCategory(id: number) {
  const db = await getDb();
  if (!db) return;

  await db.delete(categories).where(eq(categories.id, id));
}

// ============================================================================
// PRODUCT OPERATIONS
// ============================================================================

export async function createProduct(product: InsertProduct) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(products).values(product).returning({ id: products.id });
  return result[0].id;
}

/** Place d'un nouveau produit : à la suite de ceux déjà sur la carte. */
export async function nextProductOrder(snackId: number): Promise<number> {
  const db = await getDb();
  if (!db) return 0;

  const [last] = await db.select({ value: max(products.displayOrder) }).from(products).where(eq(products.snackId, snackId));
  return (last?.value ?? -1) + 1;
}

export async function getProductsBySnackId(snackId: number): Promise<Product[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(products)
    .where(eq(products.snackId, snackId))
    .orderBy(products.displayOrder, products.name);
}

export async function getAvailableProductsBySnackId(snackId: number): Promise<Product[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(products)
    .where(and(eq(products.snackId, snackId), eq(products.isAvailable, true)))
    .orderBy(products.displayOrder, products.name);
}

export async function getProductsByCategoryId(categoryId: number): Promise<Product[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(products)
    .where(eq(products.categoryId, categoryId))
    .orderBy(products.displayOrder, products.name);
}

export async function getProductById(id: number): Promise<Product | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(products).where(eq(products.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function updateProduct(id: number, data: Partial<InsertProduct>) {
  const db = await getDb();
  if (!db) return;

  await db.update(products).set(data).where(eq(products.id, id));
}

export async function deleteProduct(id: number) {
  const db = await getDb();
  if (!db) return;

  await db.delete(products).where(eq(products.id, id));
}

// ============================================================================
// ORDER OPERATIONS
// ============================================================================

export async function createOrder(order: InsertOrder) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(orders).values(order).returning({ id: orders.id });
  return result[0].id;
}

/**
 * Récupère les emails uniques des clients qui ont commandé dans un restaurant
 */
export async function getUniqueCustomerEmails(snackId: number): Promise<string[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .selectDistinct({ email: orders.customerEmail })
    .from(orders)
    .where(and(eq(orders.snackId, snackId), isNotNull(orders.customerEmail), ne(orders.customerEmail, "")));
  return rows.map((r) => r.email as string).filter(Boolean);
}

export async function createOrderItem(item: InsertOrderItem) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(orderItems).values(item).returning({ id: orderItems.id });
  return result[0].id;
}

export async function createOrderItemSupplement(supplement: InsertOrderItemSupplement) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(orderItemSupplements).values(supplement);
}

export async function getOrderById(id: number): Promise<Order | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

/**
 * Commande la plus récente portant ce numéro (les numéros repartent de 0001 chaque jour).
 * `snackId` évite toute confusion entre deux restaurants en mode multi-établissements.
 */
export async function getOrderByNumber(orderNumber: string, snackId?: number): Promise<Order | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const where = snackId
    ? and(eq(orders.orderNumber, orderNumber), eq(orders.snackId, snackId))
    : eq(orders.orderNumber, orderNumber);
  const result = await db.select().from(orders).where(where).orderBy(desc(orders.createdAt)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getOrdersBySnackId(snackId: number, limit = 200): Promise<Order[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(orders)
    .where(and(eq(orders.snackId, snackId), notInArray(orders.status, HIDDEN_ORDER_STATUSES)))
    .orderBy(desc(orders.createdAt))
    .limit(limit);
}

/** Nombre de commandes actives par créneau de retrait sur une plage horaire. */
export async function getActiveOrderPickupTimes(snackId: number, from: Date, to: Date): Promise<Date[]> {
  const db = await getDb();
  if (!db) return [];

  const rows = await db.select({ pickupTime: orders.pickupTime }).from(orders)
    .where(and(
      eq(orders.snackId, snackId),
      inArray(orders.status, ["awaiting_payment", "pending", "validated", "preparing"]),
      gte(orders.pickupTime, from),
      lt(orders.pickupTime, to),
    ));
  return rows.map(r => r.pickupTime);
}

/** Commandes dont le paiement en ligne n'est pas encore confirmé. */
export async function getOrdersAwaitingPayment(): Promise<Order[]> {
  const db = await getDb();
  if (!db) return [];
  return await db.select().from(orders).where(eq(orders.status, "awaiting_payment")).limit(200);
}

/**
 * Optimized: Get orders with items and supplements in 3 queries (instead of N+1+1)
 */
export async function getOrdersWithDetails(snackId: number, options: { limit?: number; orderId?: number } = {}) {
  const db = await getDb();
  if (!db) return [];

  // Query 1: Get orders (sans les paiements en ligne non confirmés ou abandonnés)
  const ordersList = await db.select().from(orders)
    .where(and(
      eq(orders.snackId, snackId),
      notInArray(orders.status, HIDDEN_ORDER_STATUSES),
      options.orderId ? eq(orders.id, options.orderId) : undefined,
    ))
    .orderBy(desc(orders.createdAt))
    .limit(options.limit ?? 200);

  if (ordersList.length === 0) return [];

  const orderIds = ordersList.map(o => o.id);

  // Query 2: Get all items for these orders in one query
  const allItems = await db.select().from(orderItems)
    .where(sql`${orderItems.orderId} IN (${sql.join(orderIds.map(id => sql`${id}`), sql`, `)})`);

  if (allItems.length === 0) {
    return ordersList.map(o => ({ ...o, items: [] }));
  }

  const itemIds = allItems.map(i => i.id);

  // Query 3: Get all supplements for these items in one query
  const allSupplements = await db
    .select({
      id: orderItemSupplements.id,
      orderItemId: orderItemSupplements.orderItemId,
      name: orderItemSupplements.supplementName,
      price: orderItemSupplements.supplementPrice,
    })
    .from(orderItemSupplements)
    .where(sql`${orderItemSupplements.orderItemId} IN (${sql.join(itemIds.map(id => sql`${id}`), sql`, `)})`);

  // Group supplements by item ID
  const supplementsByItemId = new Map<number, typeof allSupplements>();
  for (const sup of allSupplements) {
    const list = supplementsByItemId.get(sup.orderItemId) || [];
    list.push(sup);
    supplementsByItemId.set(sup.orderItemId, list);
  }

  // Group items by order ID
  const itemsByOrderId = new Map<number, Array<typeof allItems[0] & { supplements: typeof allSupplements }>>();
  for (const item of allItems) {
    const list = itemsByOrderId.get(item.orderId) || [];
    list.push({ ...item, supplements: supplementsByItemId.get(item.id) || [] });
    itemsByOrderId.set(item.orderId, list);
  }

  // Assemble
  return ordersList.map(order => ({
    ...order,
    items: itemsByOrderId.get(order.id) || [],
  }));
}

/** Historique des commandes : recherche par numéro, nom ou téléphone, filtre de statut, pages. */
export async function searchOrders(snackId: number, options: { search?: string; status?: string; page: number; pageSize: number }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  // % et _ sont des caractères spéciaux de LIKE : on les cherche tels quels
  const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");
  const text = options.search?.trim();
  const digits = text?.replace(/\D/g, "") ?? "";
  const where = and(
    eq(orders.snackId, snackId),
    notInArray(orders.status, HIDDEN_ORDER_STATUSES),
    options.status ? eq(orders.status, options.status) : undefined,
    text
      ? or(
          ilike(orders.orderNumber, `%${escapeLike(text)}%`),
          ilike(orders.customerName, `%${escapeLike(text)}%`),
          digits.length >= 4 ? sql`regexp_replace(${orders.customerPhone}, '[^0-9]', '', 'g') LIKE ${`%${digits}%`}` : undefined,
        )
      : undefined,
  );

  const [rows, [total]] = await Promise.all([
    db.select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      customerName: orders.customerName,
      customerPhone: orders.customerPhone,
      status: orders.status,
      paymentStatus: orders.paymentStatus,
      orderType: orders.orderType,
      isManual: orders.isManual,
      totalAmount: orders.totalAmount,
      createdAt: orders.createdAt,
    }).from(orders).where(where).orderBy(desc(orders.createdAt))
      .limit(options.pageSize).offset((options.page - 1) * options.pageSize),
    db.select({ count: count() }).from(orders).where(where),
  ]);
  return { orders: rows, total: total?.count ?? 0, pageSize: options.pageSize };
}

export async function getOrdersBySnackIdAndStatus(snackId: number, status: Order['status']): Promise<Order[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(orders)
    .where(and(eq(orders.snackId, snackId), eq(orders.status, status)))
    .orderBy(desc(orders.createdAt));
}

export async function getOrderItemsByOrderId(orderId: number): Promise<OrderItem[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
}

export async function getOrderItemSupplementsByItemId(itemId: number) {
  const db = await getDb();
  if (!db) return [];

  try {
    const results = await db
      .select({
        id: orderItemSupplements.id,
        orderItemId: orderItemSupplements.orderItemId,
        name: orderItemSupplements.supplementName,
        price: orderItemSupplements.supplementPrice,
      })
      .from(orderItemSupplements)
      .where(eq(orderItemSupplements.orderItemId, itemId));

    return results;
  } catch (error) {
    console.error('[getOrderItemSupplementsByItemId] Error:', error);
    return [];
  }
}

export async function generateOrderNumber(customerName: string, snackId: number): Promise<string> {
  const db = await getDb();
  if (!db) return 'XXXX0001';

  // Extraire initiales du nom (2 lettres prénom + 2 lettres nom)
  const nameParts = customerName.trim().toUpperCase().split(/\s+/);
  let initials = '';

  if (nameParts.length >= 2) {
    // Prénom + Nom
    initials = nameParts[0].substring(0, 2) + nameParts[1].substring(0, 2);
  } else if (nameParts.length === 1) {
    // Un seul mot, prendre les 4 premières lettres
    initials = nameParts[0].substring(0, 4).padEnd(4, 'X');
  } else {
    initials = 'XXXX';
  }

  // Numéro du jour : on repart de 0001 chaque matin, et on garantit l'unicité
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const todayOrders = await db
    .select({ count: count() })
    .from(orders)
    .where(and(eq(orders.snackId, snackId), gte(orders.createdAt, startOfDay)));

  let sequence = (todayOrders[0]?.count || 0) + 1;
  for (let attempt = 0; attempt < 50; attempt++, sequence++) {
    const candidate = `${initials}${String(sequence).padStart(4, '0')}`;
    const clash = await db.select({ id: orders.id }).from(orders)
      .where(and(eq(orders.snackId, snackId), eq(orders.orderNumber, candidate), gte(orders.createdAt, startOfDay)))
      .limit(1);
    if (clash.length === 0) return candidate;
  }
  return `${initials}${Date.now().toString().slice(-4)}`;
}

export async function updateOrderStatus(id: number, status: Order['status'], refusalReason?: string) {
  const db = await getDb();
  if (!db) return;

  const updateData: Partial<InsertOrder> = { status, updatedAt: new Date() };
  if (refusalReason !== undefined) {
    updateData.refusalReason = refusalReason;
  }

  await db.update(orders).set(updateData).where(eq(orders.id, id));
  if (status === "refused") await restoreLoyaltyPointsForOrder(id);
}

// ---------------------------------------------------------------------------
// Paiement en ligne : transitions d'état atomiques.
// Chaque fonction ne modifie la commande que si elle est encore dans l'état
// attendu, et renvoie la commande seulement à l'appelant qui a « gagné ».
// Un paiement confirmé deux fois en parallèle n'est donc traité qu'une fois.
// ---------------------------------------------------------------------------

/** Refuse une commande uniquement si elle est encore en attente de validation. */
export async function refusePendingOrder(orderId: number, reason: string): Promise<Order | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const rows = await db.update(orders)
    .set({ status: "refused", refusalReason: reason, updatedAt: new Date() })
    .where(and(eq(orders.id, orderId), eq(orders.status, "pending")))
    .returning();
  if (rows[0]) await restoreLoyaltyPointsForOrder(orderId);
  return rows[0];
}

/** Paiement confirmé : la commande part en cuisine. */
export async function confirmOrderPayment(orderId: number, paymentRef?: string | null): Promise<Order | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const rows = await db.update(orders)
    .set({ status: "pending", paymentStatus: "paid", paymentRef: paymentRef ?? null, updatedAt: new Date() })
    .where(and(eq(orders.id, orderId), eq(orders.status, "awaiting_payment")))
    .returning();
  return rows[0];
}

/** Paiement abandonné, échoué ou trop long : la commande est annulée. */
export async function cancelUnpaidOrder(orderId: number, paymentStatus: "pending" | "failed"): Promise<Order | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const rows = await db.update(orders)
    .set({ status: "cancelled", paymentStatus, updatedAt: new Date() })
    .where(and(eq(orders.id, orderId), eq(orders.status, "awaiting_payment")))
    .returning();
  if (rows[0]) await restoreLoyaltyPointsForOrder(orderId);
  return rows[0];
}

/** Change l'état du paiement uniquement s'il vaut encore `from`. */
export async function transitionPaymentStatus(orderId: number, from: string, to: string): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;

  const rows = await db.update(orders)
    .set({ paymentStatus: to })
    .where(and(eq(orders.id, orderId), eq(orders.paymentStatus, from)))
    .returning({ id: orders.id });
  return rows.length > 0;
}

/**
 * Commandes annulées dont le paiement n'a jamais été tranché (le client a pu
 * payer après l'annulation) : on continue de les surveiller pendant 24 h.
 */
export async function getCancelledOrdersWithOpenPayment(): Promise<Order[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(orders)
    .where(and(
      eq(orders.status, "cancelled"),
      eq(orders.paymentStatus, "pending"),
      isNotNull(orders.paymentId),
      sql`${orders.createdAt} > now() - interval '24 hours'`,
    ))
    .limit(100);
}

/**
 * RGPD : anonymise les données personnelles des commandes anciennes.
 * Les commandes elles-mêmes sont conservées (historique, statistiques, comptabilité).
 */
export async function anonymizeOldOrders(retentionMonths: number): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (!db || retentionMonths <= 0) return 0;

  const limit = new Date();
  limit.setMonth(limit.getMonth() - retentionMonths);

  const result = await db.update(orders)
    .set({ customerName: "Client", customerPhone: null, customerEmail: null, deliveryAddress: null, notes: null })
    .where(and(lt(orders.createdAt, limit), ne(orders.customerName, "Client")))
    .returning({ id: orders.id });
  return result.length;
}

/**
 * Commandes en attente de validation depuis trop longtemps, selon le délai choisi
 * par chaque restaurant (autoRefuseMinutes, 0 = jamais).
 */
export async function getPendingOrdersToAutoRefuse(): Promise<Order[]> {
  const db = await getDb();
  if (!db) return [];

  const rows = await db.select({ order: orders }).from(orders)
    .innerJoin(snacks, eq(orders.snackId, snacks.id))
    .where(and(
      eq(orders.status, "pending"),
      sql`${snacks.autoRefuseMinutes} > 0`,
      sql`${orders.updatedAt} < now() - (${snacks.autoRefuseMinutes} * interval '1 minute')`,
    ))
    .limit(100);
  return rows.map(r => r.order);
}

export async function updateOrder(id: number, data: Partial<InsertOrder>) {
  const db = await getDb();
  if (!db) return;

  await db.update(orders).set(data).where(eq(orders.id, id));
}

/** Coche une ligne comme préparée, uniquement si elle appartient bien à cette commande. */
export async function updateOrderItemPrepared(orderId: number, itemId: number, isPrepared: boolean): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;

  const rows = await db.update(orderItems).set({ isPrepared })
    .where(and(eq(orderItems.id, itemId), eq(orderItems.orderId, orderId)))
    .returning({ id: orderItems.id });
  return rows.length > 0;
}

// ============================================================================
// STATISTICS OPERATIONS
// ============================================================================

/**
 * Get orders for export (with items)
 */
export async function getOrdersForExport(snackId: number, startDate: Date, endDate: Date) {
  const db = await getDb();
  if (!db) return [];

  return await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      customerName: orders.customerName,
      customerPhone: orders.customerPhone,
      customerEmail: orders.customerEmail,
      status: orders.status,
      paymentStatus: orders.paymentStatus,
      totalAmount: orders.totalAmount,
      deliveryCost: orders.deliveryCost,
      orderType: orders.orderType,
      notes: orders.notes,
      createdAt: orders.createdAt,
      pickupTime: orders.pickupTime,
    })
    .from(orders)
    .where(
      and(
        eq(orders.snackId, snackId),
        sql`${orders.createdAt} >= ${startDate}`,
        sql`${orders.createdAt} <= ${endDate}`
      )
    )
    .orderBy(desc(orders.createdAt));
}

// ============================================================================
// ENHANCED ANALYTICS FUNCTIONS
// ============================================================================

/**
 * Revenue by day of week — which days perform best
 */
export async function getRevenueByDayOfWeek(snackId: number, days: number = 90) {
  const db = await getDb();
  if (!db) return [];

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  return await db
    .select({
      dayOfWeek: sql<number>`EXTRACT(DOW FROM ${localCreatedAt()})::integer`.as('dayOfWeek'),
      revenue: sum(orders.totalAmount).mapWith(Number),
      orderCount: count(),
    })
    .from(orders)
    .where(
      and(
        eq(orders.snackId, snackId),
        sql`${orders.createdAt} >= ${startDate}`,
        countedOrder
      )
    )
    .groupBy(sql`EXTRACT(DOW FROM ${localCreatedAt()})`)
    .orderBy(sql`EXTRACT(DOW FROM ${localCreatedAt()})`);
}

/**
 * Worst performing products — least sold items (still available)
 */
export async function getWorstProducts(snackId: number, limit: number = 5, days: number = 30) {
  const db = await getDb();
  if (!db) return [];

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  // Get all available products
  const allProducts = await db
    .select({ id: products.id, name: products.name, price: products.price })
    .from(products)
    .where(
      and(
        eq(products.snackId, snackId),
        eq(products.isAvailable, true)
      )
    );

  // Get products with sales over the period
  const soldProducts = await db
    .select({
      productId: orderItems.productId,
      totalQuantity: sum(orderItems.quantity).mapWith(Number),
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(
      and(
        eq(orders.snackId, snackId),
        sql`${orders.createdAt} >= ${startDate}`,
        countedOrder
      )
    )
    .groupBy(orderItems.productId);

  const soldMap = new Map(soldProducts.map(p => [p.productId, p.totalQuantity || 0]));

  return allProducts
    .map(p => ({
      productId: p.id,
      productName: p.name,
      price: p.price,
      totalQuantity: soldMap.get(p.id) || 0,
    }))
    .sort((a, b) => a.totalQuantity - b.totalQuantity)
    .slice(0, limit);
}

/**
 * Average preparation time (validated → ready) in minutes
 */
export async function getAverageProcessingTime(snackId: number, days: number = 30) {
  const db = await getDb();
  if (!db) return null;

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const result = await db
    .select({
      avgMinutes: sql<number>`AVG(EXTRACT(EPOCH FROM (${orders.updatedAt} - ${orders.createdAt})) / 60)::numeric(10,1)`.as('avgMinutes'),
      minMinutes: sql<number>`MIN(EXTRACT(EPOCH FROM (${orders.updatedAt} - ${orders.createdAt})) / 60)::numeric(10,1)`.as('minMinutes'),
      maxMinutes: sql<number>`MAX(EXTRACT(EPOCH FROM (${orders.updatedAt} - ${orders.createdAt})) / 60)::numeric(10,1)`.as('maxMinutes'),
    })
    .from(orders)
    .where(
      and(
        eq(orders.snackId, snackId),
        eq(orders.status, 'ready'),
        sql`${orders.createdAt} >= ${startDate}`
      )
    );

  return result[0] || null;
}

/**
 * Repeat customers analysis — customers who ordered more than once
 */
export async function getCustomerAnalytics(snackId: number, days: number = 90) {
  const db = await getDb();
  if (!db) return { totalCustomers: 0, repeatCustomers: 0, topCustomers: [] };

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  // Customer order counts
  const customerOrders = await db
    .select({
      customerEmail: orders.customerEmail,
      customerName: orders.customerName,
      orderCount: count(),
      totalSpent: sum(orders.totalAmount).mapWith(Number),
      lastOrder: sql<string>`MAX(${orders.createdAt})`.as('lastOrder'),
    })
    .from(orders)
    .where(
      and(
        eq(orders.snackId, snackId),
        sql`${orders.createdAt} >= ${startDate}`,
        countedOrder,
        isNotNull(orders.customerEmail)
      )
    )
    .groupBy(orders.customerEmail, orders.customerName);

  const totalCustomers = customerOrders.length;
  const repeatCustomers = customerOrders.filter(c => c.orderCount > 1).length;
  const topCustomers = customerOrders
    .sort((a, b) => (b.totalSpent || 0) - (a.totalSpent || 0))
    .slice(0, 10)
    .map(c => ({
      name: c.customerName,
      email: c.customerEmail,
      orderCount: c.orderCount,
      totalSpent: c.totalSpent || 0,
      lastOrder: c.lastOrder,
    }));

  return { totalCustomers, repeatCustomers, topCustomers };
}

/**
 * Order type distribution (pickup vs delivery)
 */
export async function getOrderTypeStats(snackId: number, days: number = 30) {
  const db = await getDb();
  if (!db) return [];

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  return await db
    .select({
      orderType: orders.orderType,
      orderCount: count(),
      totalRevenue: sum(orders.totalAmount).mapWith(Number),
    })
    .from(orders)
    .where(
      and(
        eq(orders.snackId, snackId),
        sql`${orders.createdAt} >= ${startDate}`,
        countedOrder
      )
    )
    .groupBy(orders.orderType);
}

/**
 * Refusal rate — percentage of orders refused
 */
export async function getRefusalStats(snackId: number, days: number = 30) {
  const db = await getDb();
  if (!db) return { totalOrders: 0, refusedOrders: 0, refusalRate: 0, topReasons: [] };

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const [totalResult, refusedResult] = await Promise.all([
    db.select({ count: count() }).from(orders).where(
      and(eq(orders.snackId, snackId), sql`${orders.createdAt} >= ${startDate}`)
    ),
    db.select({ count: count() }).from(orders).where(
      and(eq(orders.snackId, snackId), eq(orders.status, 'refused'), sql`${orders.createdAt} >= ${startDate}`)
    ),
  ]);

  const totalOrders = totalResult[0]?.count || 0;
  const refusedOrders = refusedResult[0]?.count || 0;
  const refusalRate = totalOrders > 0 ? Math.round((refusedOrders / totalOrders) * 100 * 10) / 10 : 0;

  // Top refusal reasons
  const reasons = await db
    .select({
      reason: orders.refusalReason,
      count: count(),
    })
    .from(orders)
    .where(
      and(
        eq(orders.snackId, snackId),
        eq(orders.status, 'refused'),
        isNotNull(orders.refusalReason),
        sql`${orders.createdAt} >= ${startDate}`
      )
    )
    .groupBy(orders.refusalReason)
    .orderBy(desc(count()))
    .limit(5);

  return { totalOrders, refusedOrders, refusalRate, topReasons: reasons };
}

/**
 * Category revenue breakdown
 */
export async function getCategoryRevenue(snackId: number, days: number = 30) {
  const db = await getDb();
  if (!db) return [];

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  return await db
    .select({
      categoryId: products.categoryId,
      categoryName: categories.name,
      totalRevenue: sum(orderItems.subtotal).mapWith(Number),
      totalQuantity: sum(orderItems.quantity).mapWith(Number),
      productCount: sql<number>`COUNT(DISTINCT ${orderItems.productId})::integer`.as('productCount'),
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .innerJoin(products, eq(orderItems.productId, products.id))
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(
      and(
        eq(orders.snackId, snackId),
        sql`${orders.createdAt} >= ${startDate}`,
        countedOrder
      )
    )
    .groupBy(products.categoryId, categories.name)
    .orderBy(desc(sum(orderItems.subtotal)));
}

/**
 * Hourly revenue heatmap data (day x hour)
 */
export async function getRevenueHeatmap(snackId: number, days: number = 30) {
  const db = await getDb();
  if (!db) return [];

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  return await db
    .select({
      dayOfWeek: sql<number>`EXTRACT(DOW FROM ${localCreatedAt()})::integer`.as('dayOfWeek'),
      hour: sql<number>`EXTRACT(HOUR FROM ${localCreatedAt()})::integer`.as('hour'),
      orderCount: count(),
      revenue: sum(orders.totalAmount).mapWith(Number),
    })
    .from(orders)
    .where(
      and(
        eq(orders.snackId, snackId),
        sql`${orders.createdAt} >= ${startDate}`,
        countedOrder
      )
    )
    .groupBy(
      sql`EXTRACT(DOW FROM ${localCreatedAt()})`,
      sql`EXTRACT(HOUR FROM ${localCreatedAt()})`
    )
    .orderBy(
      sql`EXTRACT(DOW FROM ${localCreatedAt()})`,
      sql`EXTRACT(HOUR FROM ${localCreatedAt()})`
    );
}

/**
 * Supplement popularity — most chosen supplements
 */
export async function getSupplementStats(snackId: number, days: number = 30) {
  const db = await getDb();
  if (!db) return [];

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  return await db
    .select({
      supplementName: orderItemSupplements.supplementName,
      totalQuantity: count(),
      totalRevenue: sum(orderItemSupplements.supplementPrice).mapWith(Number),
    })
    .from(orderItemSupplements)
    .innerJoin(orderItems, eq(orderItemSupplements.orderItemId, orderItems.id))
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(
      and(
        eq(orders.snackId, snackId),
        sql`${orders.createdAt} >= ${startDate}`,
        countedOrder
      )
    )
    .groupBy(orderItemSupplements.supplementName)
    .orderBy(desc(count()))
    .limit(10);
}

// ============================================================================
// PRODUCT VARIANTS OPERATIONS
// ============================================================================

export async function getVariantsByProductId(productId: number) {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(productVariants)
    .where(eq(productVariants.productId, productId))
    .orderBy(productVariants.displayOrder);
}

export async function getVariantsBySnackProducts(snackId: number) {
  const db = await getDb();
  if (!db) return [];

  return await db
    .select({
      id: productVariants.id,
      productId: productVariants.productId,
      name: productVariants.name,
      priceModifier: productVariants.priceModifier,
      displayOrder: productVariants.displayOrder,
      isAvailable: productVariants.isAvailable,
    })
    .from(productVariants)
    .innerJoin(products, eq(productVariants.productId, products.id))
    .where(eq(products.snackId, snackId))
    .orderBy(productVariants.productId, productVariants.displayOrder);
}

export async function createProductVariant(data: InsertProductVariant) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(productVariants).values(data).returning({ id: productVariants.id });
  return result[0].id;
}

export async function updateProductVariant(id: number, data: Partial<InsertProductVariant>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(productVariants).set(data).where(eq(productVariants.id, id));
}

export async function deleteProductVariant(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.delete(productVariants).where(eq(productVariants.id, id));
}

// ============================================================================
// OPENING HOURS OPERATIONS
// ============================================================================

export async function createOpeningHour(hour: InsertOpeningHour) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(openingHours).values(hour).returning({ id: openingHours.id });
  return result[0].id;
}

export async function getOpeningHoursBySnackId(snackId: number): Promise<OpeningHour[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(openingHours)
    .where(eq(openingHours.snackId, snackId))
    .orderBy(openingHours.dayOfWeek);
}

export async function updateOpeningHour(id: number, data: Partial<InsertOpeningHour>) {
  const db = await getDb();
  if (!db) return;

  await db.update(openingHours).set(data).where(eq(openingHours.id, id));
}

export async function deleteOpeningHour(id: number) {
  const db = await getDb();
  if (!db) return;

  await db.delete(openingHours).where(eq(openingHours.id, id));
}

// ============================================================================
// SUPPLEMENT OPERATIONS
// ============================================================================

export async function createSupplement(supplement: InsertSupplement) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(supplements).values(supplement).returning({ id: supplements.id });
  return result[0].id;
}

export async function getSupplementsBySnackId(snackId: number): Promise<Supplement[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(supplements)
    .where(eq(supplements.snackId, snackId))
    .orderBy(supplements.displayOrder, supplements.name);
}

export async function getAvailableSupplementsBySnackId(snackId: number): Promise<Supplement[]> {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(supplements)
    .where(and(eq(supplements.snackId, snackId), eq(supplements.isAvailable, true)))
    .orderBy(supplements.displayOrder, supplements.name);
}

export async function getSupplementById(id: number): Promise<Supplement | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(supplements).where(eq(supplements.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function updateSupplement(id: number, data: Partial<InsertSupplement>) {
  const db = await getDb();
  if (!db) return;

  await db.update(supplements).set(data).where(eq(supplements.id, id));
}

export async function deleteSupplement(id: number) {
  const db = await getDb();
  if (!db) return;

  await db.delete(supplements).where(eq(supplements.id, id));
}

// ============================================================================
// PRODUCT SUPPLEMENT OPERATIONS
// ============================================================================

export async function addSupplementToProduct(productId: number, supplementId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(productSupplements).values({
    productId,
    supplementId,
  }).returning({ id: productSupplements.id });
  return result[0].id;
}

export async function removeSupplementFromProduct(productId: number, supplementId: number) {
  const db = await getDb();
  if (!db) return;

  await db.delete(productSupplements)
    .where(and(
      eq(productSupplements.productId, productId),
      eq(productSupplements.supplementId, supplementId)
    ));
}

export async function getSupplementsByProductId(productId: number): Promise<Supplement[]> {
  const db = await getDb();
  if (!db) return [];

  const result = await db
    .select({
      supplement: supplements,
    })
    .from(productSupplements)
    .innerJoin(supplements, eq(productSupplements.supplementId, supplements.id))
    .where(eq(productSupplements.productId, productId));

  return result.map(r => r.supplement);
}

/** Pour la page de commande : quels suppléments (disponibles) sont proposés sur quels produits. */
export async function getSupplementLinksBySnack(snackId: number): Promise<Array<{ productId: number; supplementId: number }>> {
  const db = await getDb();
  if (!db) return [];

  return await db
    .select({ productId: productSupplements.productId, supplementId: productSupplements.supplementId })
    .from(productSupplements)
    .innerJoin(supplements, eq(productSupplements.supplementId, supplements.id))
    .where(and(eq(supplements.snackId, snackId), eq(supplements.isAvailable, true)));
}

export async function getProductsBySupplementId(supplementId: number): Promise<Product[]> {
  const db = await getDb();
  if (!db) return [];

  const result = await db
    .select({
      product: products,
    })
    .from(productSupplements)
    .innerJoin(products, eq(productSupplements.productId, products.id))
    .where(eq(productSupplements.supplementId, supplementId));

  return result.map(r => r.product);
}

// ============================================================================
// USER ACCOUNT MANAGEMENT
// ============================================================================

export async function updateUserEmail(userId: number, email: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    throw new Error("[Database] Cannot update user email: database not available");
  }

  await db
    .update(users)
    .set({ email, updatedAt: new Date() })
    .where(eq(users.id, userId));
}

export async function hashPassword(plainPassword: string): Promise<string> {
  const bcrypt = await import("bcryptjs");
  return bcrypt.hash(plainPassword, BCRYPT_COST);
}

/**
 * Change le mot de passe d'un compte. Reçoit le mot de passe EN CLAIR et le
 * hache ici : c'est le seul endroit qui écrit dans la colonne `password`.
 * Retourne le hash enregistré.
 */
export async function setUserPassword(userId: number, plainPassword: string): Promise<string> {
  const db = await getDb();
  if (!db) {
    throw new Error("[Database] Cannot update user password: database not available");
  }

  const hashed = await hashPassword(plainPassword);
  await db
    .update(users)
    .set({ password: hashed, failedLoginAttempts: 0, lockedUntil: null, updatedAt: new Date() })
    .where(eq(users.id, userId));
  return hashed;
}

// ============================================================================
// SUPPORT DASHBOARD FUNCTIONS
// ============================================================================

export async function getAllSnacksWithOwners() {
  const db = await getDb();
  if (!db) return [];

  const result = await db
    .select({
      id: snacks.id,
      name: snacks.name,
      slug: snacks.slug,
      email: snacks.email,
      phone: snacks.phone,
      address: snacks.address,
      isActive: snacks.isActive,
      paymentProvider: snacks.paymentProvider,
      paymentMode: snacks.paymentMode,
      ownerId: snacks.ownerId,
      ownerName: users.name,
      ownerEmail: users.email,
      createdAt: snacks.createdAt,
    })
    .from(snacks)
    .leftJoin(users, eq(snacks.ownerId, users.id))
    .orderBy(desc(snacks.createdAt));

  return result;
}

export async function getAllUsersWithSnacks() {
  const db = await getDb();
  if (!db) return [];

  const result = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      loginMethod: users.loginMethod,
      snackId: users.snackId,
      snackName: snacks.name,
      createdAt: users.createdAt,
      lastSignedIn: users.lastSignedIn,
    })
    .from(users)
    .leftJoin(snacks, eq(users.snackId, snacks.id))
    .orderBy(desc(users.createdAt));

  return result;
}

export async function getAllOrdersWithSnacks() {
  const db = await getDb();
  if (!db) return [];

  const result = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      snackId: orders.snackId,
      snackName: snacks.name,
      customerName: orders.customerName,
      customerEmail: orders.customerEmail,
      customerPhone: orders.customerPhone,
      totalAmount: orders.totalAmount,
      status: orders.status,
      paymentId: orders.paymentId,
      createdAt: orders.createdAt,
      pickupTime: orders.pickupTime,
    })
    .from(orders)
    .leftJoin(snacks, eq(orders.snackId, snacks.id))
    .orderBy(desc(orders.createdAt))
    .limit(500); // Limiter à 500 dernières commandes

  return result;
}

export async function deleteUser(userId: number): Promise<void> {
  const db = await getDb();
  if (!db) {
    throw new Error("[Database] Cannot delete user: database not available");
  }

  await db
    .delete(users)
    .where(eq(users.id, userId));
}

export async function deleteSnack(snackId: number): Promise<void> {
  const db = await getDb();
  if (!db) {
    throw new Error("[Database] Cannot delete snack: database not available");
  }

  // Supprimer en cascade dans une transaction pour la cohérence
  // Note: dans les sous-requêtes SQL brutes, on utilise les noms de colonnes SQL directement
  // (pas les références drizzle) pour éviter le double-préfixage "o.orders.snackId"
  await db.transaction(async (tx) => {
    await tx.delete(orderItemSupplements).where(
      sql`${orderItemSupplements.orderItemId} IN (SELECT oi.id FROM order_items oi JOIN orders o ON oi."orderId" = o.id WHERE o."snackId" = ${snackId})`
    );
    await tx.delete(orderItems).where(
      sql`${orderItems.orderId} IN (SELECT id FROM orders WHERE "snackId" = ${snackId})`
    );
    await tx.delete(orders).where(eq(orders.snackId, snackId));
    await tx.delete(productSupplements).where(
      sql`${productSupplements.productId} IN (SELECT id FROM products WHERE "snackId" = ${snackId})`
    );
    await tx.delete(supplements).where(eq(supplements.snackId, snackId));
    await tx.delete(products).where(eq(products.snackId, snackId));
    await tx.delete(categories).where(eq(categories.snackId, snackId));
    await tx.delete(openingHours).where(eq(openingHours.snackId, snackId));
    await tx.update(users).set({ snackId: null }).where(eq(users.snackId, snackId));
    await tx.delete(snacks).where(eq(snacks.id, snackId));
  });
}

export async function createUserWithPassword(data: {
  name: string;
  email: string;
  password: string;
  role: "user" | "admin";
  snackId: number | null;
  loginMethod: string;
}): Promise<number> {
  const db = await getDb();
  if (!db) {
    throw new Error("[Database] Cannot create user: database not available");
  }

  const hashedPassword = await hashPassword(data.password);

  const result = await db.insert(users).values({
    name: data.name,
    email: data.email,
    password: hashedPassword,
    role: data.role,
    snackId: data.snackId,
    loginMethod: data.loginMethod,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  }).returning({ id: users.id });

  return result[0].id;
}

export async function updateUser(userId: number, data: {
  name?: string;
  email?: string;
  role?: "user" | "admin";
  snackId?: number | null;
}): Promise<void> {
  const db = await getDb();
  if (!db) {
    throw new Error("[Database] Cannot update user: database not available");
  }

  await db
    .update(users)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(users.id, userId));
}

// ============================================================================
// 2FA MANAGEMENT
// ============================================================================

export async function enable2FA(userId: number, secret: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    throw new Error("[Database] Cannot enable 2FA: database not available");
  }

  await db
    .update(users)
    .set({
      twoFactorSecret: secret,
      twoFactorEnabled: true,
      updatedAt: new Date()
    })
    .where(eq(users.id, userId));
}

export async function disable2FA(userId: number): Promise<void> {
  const db = await getDb();
  if (!db) {
    throw new Error("[Database] Cannot disable 2FA: database not available");
  }

  await db
    .update(users)
    .set({
      twoFactorSecret: null,
      twoFactorEnabled: false,
      updatedAt: new Date()
    })
    .where(eq(users.id, userId));
}

// ============================================================================
// LOYALTY - Système de fidélité
// ============================================================================

/**
 * Récupère le programme de fidélité d'un restaurant
 */
export async function getLoyaltyProgram(snackId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const { loyaltyPrograms } = await import("../drizzle/schema");

  const [program] = await db
    .select()
    .from(loyaltyPrograms)
    .where(eq(loyaltyPrograms.snackId, snackId));

  return program || null; // Retourner null au lieu de undefined pour React Query
}

/**
 * Met à jour le programme de fidélité
 */
export async function updateLoyaltyProgram(
  snackId: number,
  data: {
    enabled: boolean;
    name: string;
    description?: string;
    pointsPerEuro: number;
    welcomePoints: number;
    minOrderAmount: number;
  }
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const { loyaltyPrograms } = await import("../drizzle/schema");

  console.log(`[updateLoyaltyProgram] snackId: ${snackId}, enabled: ${data.enabled}, name: ${data.name}`);

  // Vérifier si un programme existe déjà
  const existing = await db
    .select()
    .from(loyaltyPrograms)
    .where(eq(loyaltyPrograms.snackId, snackId))
    .limit(1);

  const now = new Date();

  if (existing.length === 0) {
    // Créer le programme s'il n'existe pas
    console.log(`[updateLoyaltyProgram] Création d'un nouveau programme`);
    await db.insert(loyaltyPrograms).values({
      snackId,
      ...data,
      createdAt: now,
      updatedAt: now,
    });
  } else {
    // Mettre à jour le programme existant
    console.log(`[updateLoyaltyProgram] Mise à jour du programme existant`);
    await db
      .update(loyaltyPrograms)
      .set({ ...data, updatedAt: now })
      .where(eq(loyaltyPrograms.snackId, snackId));
  }

  // Vérifier ce qui a été sauvegardé
  const updated = await db
    .select()
    .from(loyaltyPrograms)
    .where(eq(loyaltyPrograms.snackId, snackId))
    .limit(1);

  console.log(`[updateLoyaltyProgram] Après sauvegarde, enabled =`, updated[0]?.enabled);
}

/**
 * Récupère les récompenses d'un restaurant
 */
export async function getLoyaltyRewards(snackId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const { loyaltyRewards } = await import("../drizzle/schema");

  return await db
    .select()
    .from(loyaltyRewards)
    .where(eq(loyaltyRewards.snackId, snackId))
    .orderBy(loyaltyRewards.displayOrder, loyaltyRewards.pointsCost);
}

/**
 * Crée une récompense
 */
export async function createLoyaltyReward(
  snackId: number,
  data: {
    name: string;
    description?: string;
    pointsCost: number;
    type: "discount" | "free_product" | "percentage";
    value: number;
    isActive: boolean;
  }
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const { loyaltyRewards } = await import("../drizzle/schema");

  const now = new Date();
  await db.insert(loyaltyRewards).values({
    snackId,
    ...data,
    displayOrder: 0,
    createdAt: now,
    updatedAt: now,
  });
}

/**
 * Met à jour une récompense
 */
export async function updateLoyaltyReward(
  id: number,
  data: Partial<{
    name: string;
    description: string;
    pointsCost: number;
    type: "discount" | "free_product" | "percentage";
    value: number;
    isActive: boolean;
    displayOrder: number;
  }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const { loyaltyRewards } = await import("../drizzle/schema");

  await db
    .update(loyaltyRewards)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(loyaltyRewards.id, id));
}

/**
 * Supprime une récompense
 */
export async function deleteLoyaltyReward(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const { loyaltyRewards } = await import("../drizzle/schema");

  await db.delete(loyaltyRewards).where(eq(loyaltyRewards.id, id));
}

/**
 * Récupère les clients fidèles d'un restaurant
 */
export async function getLoyaltyCustomers(snackId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const { customerLoyalty } = await import("../drizzle/schema");

  return await db
    .select()
    .from(customerLoyalty)
    .where(eq(customerLoyalty.snackId, snackId))
    .orderBy(desc(customerLoyalty.points));
}

/**
 * Récupère ou crée un compte de fidélité pour un client
 */
/**
 * Compte fidélité d'un client.
 * `createIfMissing` ne doit être vrai que lorsqu'une vraie commande est terminée :
 * une simple consultation ne crée jamais de compte (ni de points de bienvenue).
 */
export async function getCustomerLoyalty(snackId: number, email: string, createIfMissing = false) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const { customerLoyalty, loyaltyPrograms } = await import("../drizzle/schema");
  email = email.trim().toLowerCase();

  // Chercher le compte existant
  const [existing] = await db
    .select()
    .from(customerLoyalty)
    .where(
      and(
        eq(customerLoyalty.snackId, snackId),
        eq(customerLoyalty.customerEmail, email)
      )
    );

  if (existing) {
    return existing;
  }
  if (!createIfMissing) {
    return null;
  }

  // Créer un nouveau compte avec les points de bienvenue
  const program = await getLoyaltyProgram(snackId);
  if (!program || !program.enabled) {
    return null;
  }

  const now = new Date();
  const [newCustomer] = await db
    .insert(customerLoyalty)
    .values({
      snackId,
      customerEmail: email,
      customerPhone: "",
      customerName: email.split("@")[0], // Nom temporaire
      points: program.welcomePoints || 0,
      totalEarned: program.welcomePoints || 0,
      totalSpent: 0,
      ordersCount: 0,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  // Enregistrer la transaction de bienvenue si des points offerts
  if (program.welcomePoints > 0) {
    const { loyaltyTransactions } = await import("../drizzle/schema");
    await db.insert(loyaltyTransactions).values({
      customerLoyaltyId: newCustomer.id,
      snackId,
      points: program.welcomePoints,
      type: "welcome",
      description: `Bienvenue ! ${program.welcomePoints} points offerts`,
      createdAt: now,
    });
  }

  return newCustomer;
}

/**
 * Ajoute des points de fidélité pour une commande
 */
export async function addLoyaltyPoints(
  snackId: number,
  email: string,
  orderId: number,
  orderAmount: number
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const { customerLoyalty, loyaltyTransactions } = await import("../drizzle/schema");

  const program = await getLoyaltyProgram(snackId);
  if (!program || !program.enabled) {
    return;
  }

  // Vérifier le montant minimum
  if (orderAmount < program.minOrderAmount) {
    return;
  }

  // Calculer les points
  const pointsEarned = Math.floor((orderAmount / 100) * program.pointsPerEuro);
  if (pointsEarned <= 0) {
    return;
  }

  // Une commande ne rapporte des points qu'une seule fois
  const alreadyCredited = await db
    .select({ id: loyaltyTransactions.id })
    .from(loyaltyTransactions)
    .where(and(eq(loyaltyTransactions.orderId, orderId), eq(loyaltyTransactions.type, "earn")))
    .limit(1);
  if (alreadyCredited.length > 0) {
    return;
  }

  // Obtenir ou créer le compte client
  let customer = await getCustomerLoyalty(snackId, email, true);
  if (!customer) {
    return;
  }

  // Mettre à jour les points (incréments faits par la base, sans risque de perte)
  await db
    .update(customerLoyalty)
    .set({
      points: sql`${customerLoyalty.points} + ${pointsEarned}`,
      totalEarned: sql`${customerLoyalty.totalEarned} + ${pointsEarned}`,
      totalSpent: sql`${customerLoyalty.totalSpent} + ${orderAmount}`,
      ordersCount: sql`${customerLoyalty.ordersCount} + 1`,
      lastOrderAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(customerLoyalty.id, customer.id));

  // Enregistrer la transaction
  await db.insert(loyaltyTransactions).values({
    customerLoyaltyId: customer.id,
    snackId,
    orderId,
    points: pointsEarned,
    type: "earn",
    description: `Commande ${orderId} - ${(orderAmount / 100).toFixed(2)}€`,
    createdAt: new Date(),
  });
}

/**
 * Débite des points de fidélité pour une récompense.
 * Le débit est atomique : il échoue si le solde est insuffisant, même si deux
 * commandes arrivent en même temps. Retourne false si le débit est impossible.
 */
export async function spendLoyaltyPoints(
  snackId: number,
  email: string,
  points: number,
  description: string,
): Promise<boolean> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const { customerLoyalty, loyaltyTransactions } = await import("../drizzle/schema");

  const rows = await db
    .update(customerLoyalty)
    .set({ points: sql`${customerLoyalty.points} - ${points}`, updatedAt: new Date() })
    .where(and(
      eq(customerLoyalty.snackId, snackId),
      eq(customerLoyalty.customerEmail, email.trim().toLowerCase()),
      gte(customerLoyalty.points, points),
    ))
    .returning({ id: customerLoyalty.id });
  if (rows.length === 0) return false;

  await db.insert(loyaltyTransactions).values({
    customerLoyaltyId: rows[0].id,
    snackId,
    points: -points,
    type: "redeem",
    description,
    createdAt: new Date(),
  });
  return true;
}

/**
 * Rend au client les points dépensés pour une commande annulée ou refusée.
 * Sans effet si la commande n'avait rien dépensé, ou si les points ont déjà été rendus.
 */
export async function restoreLoyaltyPointsForOrder(orderId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const { customerLoyalty, loyaltyTransactions } = await import("../drizzle/schema");

  const [order] = await db
    .select({
      snackId: orders.snackId,
      email: orders.customerEmail,
      orderNumber: orders.orderNumber,
      spent: orders.loyaltyPointsSpent,
    })
    .from(orders)
    .where(eq(orders.id, orderId));
  if (!order || order.spent <= 0 || !order.email) return;

  // Remise à zéro conditionnelle : un seul appel peut « gagner », donc un seul crédit
  const claimed = await db
    .update(orders)
    .set({ loyaltyPointsSpent: 0 })
    .where(and(eq(orders.id, orderId), eq(orders.loyaltyPointsSpent, order.spent)))
    .returning({ id: orders.id });
  if (claimed.length === 0) return;

  const accounts = await db
    .update(customerLoyalty)
    .set({ points: sql`${customerLoyalty.points} + ${order.spent}`, updatedAt: new Date() })
    .where(and(eq(customerLoyalty.snackId, order.snackId), eq(customerLoyalty.customerEmail, order.email)))
    .returning({ id: customerLoyalty.id });
  if (accounts.length === 0) return;

  await db.insert(loyaltyTransactions).values({
    customerLoyaltyId: accounts[0].id,
    snackId: order.snackId,
    orderId,
    points: order.spent,
    type: "adjust",
    description: `Points rendus - commande ${order.orderNumber} annulée`,
    createdAt: new Date(),
  });
}

// ============================================================================
// PROMO CODES SYSTEM (Marketing & RGPD)
// ============================================================================

/**
 * Récupère tous les codes promo d'un restaurant
 */
export async function getPromoCodes(snackId: number) {
  const db = await getDb();
  if (!db) return [];

  return await db
    .select()
    .from(promoCodes)
    .where(eq(promoCodes.snackId, snackId))
    .orderBy(desc(promoCodes.createdAt));
}

/**
 * Récupère un code promo par ID (avec vérification snackId)
 */
export async function getPromoCodeById(id: number, snackId: number) {
  const db = await getDb();
  if (!db) return null;

  const result = await db
    .select()
    .from(promoCodes)
    .where(
      and(
        eq(promoCodes.id, id),
        eq(promoCodes.snackId, snackId)
      )
    );

  return result[0] || null;
}

/**
 * Récupère un code promo par code (avec vérification snackId)
 */
export async function getPromoCodeByCode(code: string, snackId: number) {
  const db = await getDb();
  if (!db) return null;

  const result = await db
    .select()
    .from(promoCodes)
    .where(
      and(
        eq(promoCodes.code, code.trim().toUpperCase()),
        eq(promoCodes.snackId, snackId)
      )
    );

  return result[0] || null;
}

/**
 * Crée un nouveau code promo
 */
export async function createPromoCode(snackId: number, data: {
  code: string;
  description?: string;
  type: "percentage" | "discount";
  value: number;
  usageLimit?: number;
  usagePerCustomer?: number;
  minOrderAmount?: number;
  validFrom: Date;
  validUntil?: Date;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const now = new Date();

  const result = await db.insert(promoCodes).values({
    snackId,
    code: data.code.toUpperCase(),
    description: data.description,
    type: data.type,
    value: data.value,
    usageLimit: data.usageLimit,
    usagePerCustomer: data.usagePerCustomer || 1,
    usedCount: 0,
    minOrderAmount: data.minOrderAmount || 0,
    validFrom: data.validFrom,
    validUntil: data.validUntil,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  return result;
}

/**
 * Met à jour un code promo
 */
export async function updatePromoCode(id: number, snackId: number, data: Partial<{
  code: string;
  description: string;
  type: "percentage" | "discount";
  value: number;
  usageLimit: number;
  usagePerCustomer: number;
  minOrderAmount: number;
  validFrom: Date;
  validUntil: Date;
  isActive: boolean;
}>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  // Vérifier que le code appartient au restaurant
  const existing = await getPromoCodeById(id, snackId);
  if (!existing) {
    throw new Error("Code promo non trouvé ou accès refusé");
  }

  await db
    .update(promoCodes)
    .set({
      ...data,
      updatedAt: new Date(),
    })
    .where(eq(promoCodes.id, id));
}

/**
 * Supprime un code promo
 */
export async function deletePromoCode(id: number, snackId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  // Vérifier que le code appartient au restaurant
  const existing = await getPromoCodeById(id, snackId);
  if (!existing) {
    throw new Error("Code promo non trouvé ou accès refusé");
  }

  await db
    .delete(promoCodes)
    .where(eq(promoCodes.id, id));
}

/**
 * Valide un code promo pour une commande
 * Retourne le code s'il est valide, null sinon avec message d'erreur
 */
export async function validatePromoCode(
  code: string,
  snackId: number,
  customerEmail: string,
  orderAmount: number
): Promise<{ valid: boolean; promoCode?: any; error?: string; discountAmount?: number }> {
  const db = await getDb();
  if (!db) return { valid: false, error: "Base de données indisponible" };

  // 1. Récupérer le code promo
  const promoCode = await getPromoCodeByCode(code, snackId);

  if (!promoCode) {
    return { valid: false, error: "Ce code promo n'existe pas" };
  }

  // 2. Vérifier si actif
  if (!promoCode.isActive) {
    return { valid: false, error: "Ce code promo n'est plus disponible" };
  }

  // 3. Vérifier la date de validité
  const now = new Date();
  if (promoCode.validFrom && new Date(promoCode.validFrom) > now) {
    return { valid: false, error: "Ce code promo n'est pas encore valide" };
  }
  if (promoCode.validUntil && new Date(promoCode.validUntil) < now) {
    return { valid: false, error: "Ce code promo a expiré" };
  }

  // 4. Vérifier le montant minimum
  if (orderAmount < promoCode.minOrderAmount) {
    const minAmount = (promoCode.minOrderAmount / 100).toFixed(2);
    return { valid: false, error: `Montant minimum requis : ${minAmount}€` };
  }

  // 5. Vérifier la limite totale d'utilisations
  if (promoCode.usageLimit && promoCode.usedCount >= promoCode.usageLimit) {
    return { valid: false, error: "Ce code promo a atteint sa limite d'utilisation" };
  }

  // 6. Vérifier la limite par client
  const customerUsageCount = await db
    .select({ count: count() })
    .from(promoCodeUsage)
    .where(
      and(
        eq(promoCodeUsage.promoCodeId, promoCode.id),
        eq(promoCodeUsage.customerEmail, customerEmail)
      )
    );

  const usageCount = customerUsageCount[0]?.count || 0;
  if (usageCount >= promoCode.usagePerCustomer) {
    return { valid: false, error: "Vous avez déjà utilisé ce code promo" };
  }

  // 7. Calculer le montant de la réduction
  let discountAmount = 0;
  if (promoCode.type === "percentage") {
    discountAmount = Math.floor((orderAmount * promoCode.value) / 100);
  } else {
    discountAmount = Math.min(promoCode.value, orderAmount);
  }

  return {
    valid: true,
    promoCode,
    discountAmount
  };
}

/**
 * Applique un code promo à une commande (après validation)
 */
export async function applyPromoCode(
  promoCodeId: number,
  orderId: number,
  snackId: number,
  customerEmail: string,
  discountAmount: number
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  // Enregistrer l'utilisation
  await db.insert(promoCodeUsage).values({
    promoCodeId,
    orderId,
    snackId,
    customerEmail,
    discountAmount,
    usedAt: new Date(),
  });

  // Incrémenter le compteur d'utilisations
  await db
    .update(promoCodes)
    .set({
      usedCount: sql`${promoCodes.usedCount} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(promoCodes.id, promoCodeId));
}

/**
 * Récupère les statistiques d'un code promo
 */
export async function getPromoCodeStats(promoCodeId: number, snackId: number) {
  const db = await getDb();
  if (!db) return null;

  // Vérifier que le code appartient au restaurant
  const promoCode = await getPromoCodeById(promoCodeId, snackId);
  if (!promoCode) return null;

  const stats = await db
    .select({
      totalUses: count(),
      totalDiscount: sum(promoCodeUsage.discountAmount),
      uniqueCustomers: sql<number>`COUNT(DISTINCT ${promoCodeUsage.customerEmail})`,
    })
    .from(promoCodeUsage)
    .where(eq(promoCodeUsage.promoCodeId, promoCodeId));

  return stats[0] || { totalUses: 0, totalDiscount: 0, uniqueCustomers: 0 };
}

/**
 * Récupère l'historique d'utilisation d'un code promo
 */
export async function getPromoCodeUsageHistory(promoCodeId: number, snackId: number) {
  const db = await getDb();
  if (!db) return [];

  // Vérifier que le code appartient au restaurant
  const promoCode = await getPromoCodeById(promoCodeId, snackId);
  if (!promoCode) return [];

  return await db
    .select()
    .from(promoCodeUsage)
    .where(eq(promoCodeUsage.promoCodeId, promoCodeId))
    .orderBy(desc(promoCodeUsage.usedAt));
}

// ============================================================================
// MARKETING & RGPD
// ============================================================================

/**
 * Récupère les emails uniques des clients d'un restaurant
 * Exclut automatiquement ceux qui ont opt-out
 */
export async function getCustomerEmails(snackId: number, includeOptedOut = false) {
  const db = await getDb();
  if (!db) return [];

  // Récupérer tous les emails uniques des commandes
  const allEmails = await db
    .selectDistinct({ email: orders.customerEmail })
    .from(orders)
    .where(
      and(
        eq(orders.snackId, snackId),
        sql`${orders.customerEmail} IS NOT NULL`,
        sql`${orders.customerEmail} != ''`
      )
    );

  if (includeOptedOut) {
    return allEmails.map(e => e.email);
  }

  // Récupérer les emails qui ont opt-out
  const optedOutEmails = await db
    .select({ email: marketingOptOuts.customerEmail })
    .from(marketingOptOuts)
    .where(eq(marketingOptOuts.snackId, snackId));

  const optedOutSet = new Set(optedOutEmails.map(e => e.email));

  // Filtrer les emails opt-out
  return allEmails
    .map(e => e.email)
    .filter((email): email is string => !!email && !optedOutSet.has(email.toLowerCase()));
}

/**
 * Vérifie si un client a opt-out des emails marketing
 */
export async function hasOptedOut(snackId: number, email: string): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;

  const result = await db
    .select()
    .from(marketingOptOuts)
    .where(
      and(
        eq(marketingOptOuts.snackId, snackId),
        eq(marketingOptOuts.customerEmail, email)
      )
    );

  return result.length > 0;
}

/**
 * Enregistre un opt-out (désinscription) - RGPD
 */
export async function optOutFromMarketing(snackId: number, email: string, reason?: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  // Vérifier si déjà opt-out
  const existing = await hasOptedOut(snackId, email);
  if (existing) {
    return; // Déjà désinscrit
  }

  await db.insert(marketingOptOuts).values({
    snackId,
    customerEmail: email,
    optedOutAt: new Date(),
    reason,
  });
}

/**
 * Réinscrit un client aux emails marketing (opt-in)
 */
export async function optInToMarketing(snackId: number, email: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .delete(marketingOptOuts)
    .where(
      and(
        eq(marketingOptOuts.snackId, snackId),
        eq(marketingOptOuts.customerEmail, email)
      )
    );
}

/**
 * RGPD - Récupérer un résumé des données d'un client par email (pour un restaurant donné)
 */
export async function getCustomerDataSummary(snackId: number, email: string) {
  const db = await getDb();
  if (!db) return null;
  const { customerLoyalty, promoCodeUsage, marketingOptOuts } = await import("../drizzle/schema");

  // Orders with this email
  const ordersResult = await db
    .select({ count: count(), totalAmount: sum(orders.totalAmount) })
    .from(orders)
    .where(and(eq(orders.snackId, snackId), eq(orders.customerEmail, email)));

  // Loyalty
  const [loyalty] = await db
    .select()
    .from(customerLoyalty)
    .where(and(eq(customerLoyalty.snackId, snackId), eq(customerLoyalty.customerEmail, email)));

  // Promo code usage count
  const [promoUsage] = await db
    .select({ count: count() })
    .from(promoCodeUsage)
    .where(and(eq(promoCodeUsage.snackId, snackId), eq(promoCodeUsage.customerEmail, email)));

  // Opt-out status
  const [optOut] = await db
    .select()
    .from(marketingOptOuts)
    .where(and(eq(marketingOptOuts.snackId, snackId), eq(marketingOptOuts.customerEmail, email)));

  return {
    email,
    ordersCount: ordersResult[0]?.count ?? 0,
    totalSpent: ordersResult[0]?.totalAmount ?? 0,
    loyaltyPoints: loyalty?.points ?? 0,
    loyaltyTotalEarned: loyalty?.totalEarned ?? 0,
    hasLoyaltyAccount: !!loyalty,
    promoCodesUsed: promoUsage?.count ?? 0,
    isOptedOutMarketing: !!optOut,
  };
}

/**
 * RGPD - Supprimer toutes les données personnelles d'un client (droit à l'effacement)
 * Anonymise les commandes (garde l'historique mais efface l'email),
 * supprime le compte fidélité et les transactions,
 * supprime l'utilisation de promos,
 * ajoute un opt-out marketing permanent.
 */
export async function deleteCustomerData(snackId: number, email: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const { customerLoyalty, loyaltyTransactions, promoCodeUsage, marketingOptOuts } = await import("../drizzle/schema");

  // 1. Anonymise les commandes : on garde les montants (comptabilité), plus aucune donnée personnelle
  await db
    .update(orders)
    .set({ customerName: "Client", customerEmail: null, customerPhone: null, deliveryAddress: null, notes: null })
    .where(and(eq(orders.snackId, snackId), eq(orders.customerEmail, email)));

  // 2. Delete loyalty transactions linked to this customer
  const [loyaltyAccount] = await db
    .select({ id: customerLoyalty.id })
    .from(customerLoyalty)
    .where(and(eq(customerLoyalty.snackId, snackId), eq(customerLoyalty.customerEmail, email)));

  if (loyaltyAccount) {
    await db
      .delete(loyaltyTransactions)
      .where(eq(loyaltyTransactions.customerLoyaltyId, loyaltyAccount.id));

    await db
      .delete(customerLoyalty)
      .where(eq(customerLoyalty.id, loyaltyAccount.id));
  }

  // 3. Delete promo code usage records
  await db
    .delete(promoCodeUsage)
    .where(and(eq(promoCodeUsage.snackId, snackId), eq(promoCodeUsage.customerEmail, email)));

  // 4. Ensure marketing opt-out (so email won't be re-contacted)
  const alreadyOptedOut = await hasOptedOut(snackId, email);
  if (!alreadyOptedOut) {
    await db.insert(marketingOptOuts).values({
      snackId,
      customerEmail: email,
      optedOutAt: new Date(),
      reason: "RGPD - Demande de suppression des données",
    });
  }
}

/**
 * Récupère les statistiques clients pour ciblage marketing
 */
export async function getCustomerStats(snackId: number, email: string) {
  const db = await getDb();
  if (!db) return null;

  const stats = await db
    .select({
      totalOrders: count(),
      totalSpent: sum(orders.totalAmount),
      lastOrderDate: sql<Date>`MAX(${orders.createdAt})`,
    })
    .from(orders)
    .where(
      and(
        eq(orders.snackId, snackId),
        eq(orders.customerEmail, email)
      )
    );

  return stats[0];
}

// ============================================================================
// EMAIL CONFIGURATION (Secure SMTP settings)
// ============================================================================

/**
 * Récupère la configuration email d'un restaurant
 */
export async function getEmailConfig(snackId: number) {
  const db = await getDb();
  if (!db) return null;

  const result = await db
    .select()
    .from(emailConfigs)
    .where(eq(emailConfigs.snackId, snackId));

  return result[0] || null;
}

/**
 * Crée ou met à jour la configuration email d'un restaurant
 */
export async function upsertEmailConfig(snackId: number, data: {
  provider: "smtp" | "resend" | "sendgrid" | "default";
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPassword?: string; // Sera chiffré automatiquement
  apiKey?: string; // Sera chiffré automatiquement
  fromEmail: string;
  fromName: string;
  replyToEmail?: string;
  isActive?: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const existing = await getEmailConfig(snackId);
  const now = new Date();

  // Chiffrer les données sensibles
  const encryptedData = {
    ...data,
    smtpPassword: data.smtpPassword ? encrypt(data.smtpPassword) : undefined,
    apiKey: data.apiKey ? encrypt(data.apiKey) : undefined,
  };

  if (existing) {
    // Mise à jour
    await db
      .update(emailConfigs)
      .set({
        ...encryptedData,
        updatedAt: now,
      })
      .where(eq(emailConfigs.id, existing.id));

    return existing.id;
  } else {
    // Création
    const result = await db.insert(emailConfigs).values({
      snackId,
      ...encryptedData,
      isActive: data.isActive ?? false,
      createdAt: now,
      updatedAt: now,
    }).returning({ id: emailConfigs.id });

    return result[0]?.id;
  }
}

/**
 * Teste la configuration email et met à jour le statut
 */
export async function updateEmailConfigTestStatus(
  snackId: number,
  status: "success" | "failed" | "pending",
  error?: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(emailConfigs)
    .set({
      testStatus: status,
      lastTestedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(emailConfigs.snackId, snackId));
}

/**
 * Active/désactive la configuration email
 */
export async function toggleEmailConfig(snackId: number, isActive: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(emailConfigs)
    .set({
      isActive,
      updatedAt: new Date(),
    })
    .where(eq(emailConfigs.snackId, snackId));
}

/**
 * Supprime la configuration email d'un restaurant
 */
export async function deleteEmailConfig(snackId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .delete(emailConfigs)
    .where(eq(emailConfigs.snackId, snackId));
}

// ============================================================================
// ADMINISTRATION — Health Stats
// ============================================================================

export async function getHealthStats() {
  const db = await getDb();
  if (!db) return null;

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const [totalStats] = await db
    .select({ total: sum(orders.totalAmount), cnt: count() })
    .from(orders)
    .where(countedOrder);

  const [monthStats] = await db
    .select({ total: sum(orders.totalAmount), cnt: count() })
    .from(orders)
    .where(
      and(
        countedOrder,
        sql`${orders.createdAt} >= ${startOfMonth.toISOString()}`
      )
    );

  const [lastMonthStats] = await db
    .select({ total: sum(orders.totalAmount), cnt: count() })
    .from(orders)
    .where(
      and(
        countedOrder,
        sql`${orders.createdAt} >= ${startOfLastMonth.toISOString()}`,
        sql`${orders.createdAt} < ${startOfMonth.toISOString()}`
      )
    );

  const [snackStats] = await db
    .select({
      total: count(),
      active: sql<number>`SUM(CASE WHEN ${snacks.isActive} = true THEN 1 ELSE 0 END)`,
    })
    .from(snacks);

  const totalSnacks = Number(snackStats?.total || 0);
  const activeSnacks = Number(snackStats?.active || 0);
  const inactiveSnacks = totalSnacks - activeSnacks;

  return {
    totalRevenue: Number(totalStats?.total || 0),
    totalOrders: Number(totalStats?.cnt || 0),
    revenueThisMonth: Number(monthStats?.total || 0),
    ordersThisMonth: Number(monthStats?.cnt || 0),
    revenueLastMonth: Number(lastMonthStats?.total || 0),
    ordersLastMonth: Number(lastMonthStats?.cnt || 0),
    totalSnacks,
    activeSnacks,
    inactiveSnacks,
  };
}

// ============================================================================
// ADMINISTRATION — Anomaly Detection
// ============================================================================

export async function getAnomalies(inactiveDaysThreshold = 7) {
  const db = await getDb();
  if (!db) return [];

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - inactiveDaysThreshold);

  const anomalies: Array<{
    type: "no_orders" | "payment_failed" | "inactive_new";
    snackId: number;
    snackName: string;
    message: string;
    severity: "warning" | "error";
    detectedAt: string;
  }> = [];

  // Snacks actifs sans commande depuis X jours — requête optimisée avec subquery
  const activeSnacksWithLastOrder = await db
    .select({
      id: snacks.id,
      name: snacks.name,
      createdAt: snacks.createdAt,
      lastOrderAt: sql<number | null>`(SELECT MAX(${orders.createdAt}) FROM ${orders} WHERE ${orders.snackId} = ${snacks.id})`.as('lastOrderAt'),
    })
    .from(snacks)
    .where(eq(snacks.isActive, true));

  for (const snack of activeSnacksWithLastOrder) {
    const snackOldEnough = new Date(snack.createdAt) < cutoffDate;
    const lastOrderDate = snack.lastOrderAt ? new Date(snack.lastOrderAt) : null;
    if (snackOldEnough && (!lastOrderDate || lastOrderDate < cutoffDate)) {
      anomalies.push({
        type: "no_orders",
        snackId: snack.id,
        snackName: snack.name,
        message: `Aucune commande depuis plus de ${inactiveDaysThreshold} jours${!lastOrderDate ? " (jamais commandé)" : ""}`,
        severity: "warning",
        detectedAt: new Date().toISOString(),
      });
    }
  }

  // Commandes refusées dont le remboursement n'a pas abouti
  const failedPayments = await db
    .select({
      snackId: orders.snackId,
      snackName: snacks.name,
      orderNumber: orders.orderNumber,
    })
    .from(orders)
    .leftJoin(snacks, eq(orders.snackId, snacks.id))
    .where(
      eq(orders.paymentStatus, "refund_failed")
    )
    .orderBy(desc(orders.createdAt))
    .limit(20);

  for (const fp of failedPayments) {
    if (fp.snackName) {
      anomalies.push({
        type: "payment_failed",
        snackId: fp.snackId,
        snackName: fp.snackName,
        message: `Remboursement à faire à la main pour la commande #${fp.orderNumber}`,
        severity: "error",
        detectedAt: new Date().toISOString(),
      });
    }
  }

  return anomalies;
}

// ============================================================================
// ADMINISTRATION — Menu Templates
// ============================================================================

const MENU_TEMPLATES: Record<string, { categories: Array<{ name: string; products: Array<{ name: string; price: number; description?: string }> }> }> = {
  pizzeria: {
    categories: [
      { name: "Pizzas", products: [
        { name: "Margherita", price: 900, description: "Tomate, mozzarella, basilic" },
        { name: "Reine", price: 1100, description: "Tomate, mozzarella, jambon, champignons" },
        { name: "4 Fromages", price: 1200, description: "Mozzarella, gorgonzola, parmesan, chèvre" },
        { name: "Pepperoni", price: 1150, description: "Tomate, mozzarella, pepperoni" },
        { name: "Végétarienne", price: 1050, description: "Tomate, légumes grillés, mozzarella" },
      ]},
      { name: "Desserts", products: [
        { name: "Tiramisu", price: 500, description: "Café, mascarpone, biscuits" },
        { name: "Panna cotta", price: 450, description: "Crème cuite, coulis de framboise" },
      ]},
      { name: "Boissons", products: [
        { name: "Coca-Cola 33cl", price: 250 },
        { name: "Limonade", price: 200 },
        { name: "Eau minérale", price: 150 },
      ]},
    ],
  },
  burger: {
    categories: [
      { name: "Burgers", products: [
        { name: "Classic Burger", price: 800, description: "Steak, salade, tomate, cornichon" },
        { name: "Cheese Burger", price: 900, description: "Steak, cheddar, salade, tomate" },
        { name: "Double Burger", price: 1100, description: "Double steak, double cheddar" },
        { name: "Veggie Burger", price: 850, description: "Steak végétal, avocat, tomate" },
      ]},
      { name: "Sides", products: [
        { name: "Frites maison", price: 350 },
        { name: "Onion Rings", price: 400 },
        { name: "Coleslaw", price: 300 },
      ]},
      { name: "Boissons", products: [
        { name: "Soda 33cl", price: 250 },
        { name: "Milkshake", price: 450 },
        { name: "Eau", price: 150 },
      ]},
    ],
  },
  kebab: {
    categories: [
      { name: "Kebabs", products: [
        { name: "Kebab simple", price: 700, description: "Viande, salade, tomate, sauce blanche" },
        { name: "Kebab fromage", price: 800, description: "Viande, fromage fondu, sauce" },
        { name: "Assiette kebab", price: 1100, description: "Viande, frites, salade" },
        { name: "Sandwich grec", price: 750, description: "Viande, feta, tzatziki" },
      ]},
      { name: "Garnitures", products: [
        { name: "Frites", price: 300 },
        { name: "Taboulé", price: 350 },
        { name: "Salade", price: 250 },
      ]},
      { name: "Boissons", products: [
        { name: "Ayran", price: 200 },
        { name: "Soda", price: 250 },
        { name: "Eau", price: 150 },
      ]},
    ],
  },
  sushi: {
    categories: [
      { name: "Makis", products: [
        { name: "Maki Saumon (6pc)", price: 750 },
        { name: "Maki Thon (6pc)", price: 800 },
        { name: "Maki Concombre (6pc)", price: 550 },
      ]},
      { name: "Sushis", products: [
        { name: "Sushi Saumon (2pc)", price: 500 },
        { name: "Sushi Thon (2pc)", price: 550 },
        { name: "Sushi Crevette (2pc)", price: 480 },
      ]},
      { name: "Boissons", products: [
        { name: "Thé vert chaud", price: 250 },
        { name: "Soda", price: 250 },
        { name: "Eau", price: 150 },
      ]},
    ],
  },
  brasserie: {
    categories: [
      { name: "Entrées", products: [
        { name: "Soupe à l'oignon", price: 900 },
        { name: "Escargots bourguignons", price: 1200 },
        { name: "Salade niçoise", price: 1100 },
      ]},
      { name: "Plats", products: [
        { name: "Steak frites", price: 1800 },
        { name: "Croque-monsieur", price: 1000 },
        { name: "Tartare de boeuf", price: 1900 },
      ]},
      { name: "Desserts", products: [
        { name: "Crème brûlée", price: 700 },
        { name: "Mousse au chocolat", price: 650 },
        { name: "Profiteroles", price: 750 },
      ]},
      { name: "Boissons", products: [
        { name: "Café", price: 250 },
        { name: "Bière pression", price: 400 },
        { name: "Eau", price: 150 },
      ]},
    ],
  },
};

export async function applyMenuTemplate(snackId: number, templateId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const template = MENU_TEMPLATES[templateId];
  if (!template) throw new Error(`Template "${templateId}" introuvable`);

  // Déterminer l'ordre de départ pour ne pas écraser les catégories existantes
  const existing = await db.select({ displayOrder: categories.displayOrder }).from(categories).where(eq(categories.snackId, snackId)).orderBy(desc(categories.displayOrder)).limit(1);
  let catOrder = (existing[0]?.displayOrder ?? -1) + 1;

  for (const cat of template.categories) {
    const [newCat] = await db.insert(categories).values({
      snackId,
      name: cat.name,
      displayOrder: catOrder++,
      createdAt: new Date(),
      updatedAt: new Date(),
    }).returning({ id: categories.id });

    let prodOrder = 0;
    for (const prod of cat.products) {
      await db.insert(products).values({
        snackId,
        categoryId: newCat.id,
        name: prod.name,
        description: prod.description ?? null,
        price: prod.price,
        isAvailable: true,
        displayOrder: prodOrder++,
        maxOptions: 0,
        maxSauces: 0,
        maxSupplements: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }
  }
}

// ============================================================================
// ADMINISTRATION — Graphiques
// ============================================================================

/**
 * Orders per day across the whole platform (all snacks)
 */
export async function getPlatformOrdersByDay(days: number = 30) {
  const db = await getDb();
  if (!db) return [];
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  startDate.setHours(0, 0, 0, 0);

  return await db
    .select({
      date: sql<string>`DATE(${localCreatedAt()})`.as('date'),
      orderCount: count(),
      revenue: sum(orders.totalAmount).mapWith(Number),
    })
    .from(orders)
    .where(
      and(
        sql`${orders.createdAt} >= ${startDate}`,
        countedOrder
      )
    )
    .groupBy(sql`DATE(${localCreatedAt()})`)
    .orderBy(sql`DATE(${localCreatedAt()})`);
}

/**
 * Revenue breakdown by restaurant (all time or last N days)
 */
export async function getRevenueByRestaurant(days: number = 30) {
  const db = await getDb();
  if (!db) return [];
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  startDate.setHours(0, 0, 0, 0);

  return await db
    .select({
      snackId: orders.snackId,
      snackName: snacks.name,
      revenue: sum(orders.totalAmount).mapWith(Number),
      orderCount: count(),
    })
    .from(orders)
    .leftJoin(snacks, eq(orders.snackId, snacks.id))
    .where(
      and(
        sql`${orders.createdAt} >= ${startDate}`,
        countedOrder
      )
    )
    .groupBy(orders.snackId, snacks.name)
    .orderBy(desc(sum(orders.totalAmount)));
}

/**
 * Order acceptance/refusal rates per day (for pie chart)
 */
export async function getPlatformOrderStatusRates(days: number = 30) {
  const db = await getDb();
  if (!db) return [];
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  startDate.setHours(0, 0, 0, 0);

  return await db
    .select({
      status: orders.status,
      count: count(),
      revenue: sum(orders.totalAmount).mapWith(Number),
    })
    .from(orders)
    .where(sql`${orders.createdAt} >= ${startDate}`)
    .groupBy(orders.status);
}

// ============================================================================
// RESTAURANT ANALYTICS — Enhanced Charts
// ============================================================================

/**
 * Daily revenue timeseries for a restaurant (for recharts line/area chart)
 */
export async function getRestaurantDailyTimeseries(snackId: number, days: number = 30) {
  const db = await getDb();
  if (!db) return [];
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  startDate.setHours(0, 0, 0, 0);

  return await db
    .select({
      date: sql<string>`DATE(${localCreatedAt()})`.as('date'),
      revenue: sum(orders.totalAmount).mapWith(Number),
      orderCount: count(),
      avgOrder: sql<number>`ROUND(AVG(${orders.totalAmount}))`.as('avgOrder'),
    })
    .from(orders)
    .where(
      and(
        eq(orders.snackId, snackId),
        sql`${orders.createdAt} >= ${startDate}`,
        countedOrder
      )
    )
    .groupBy(sql`DATE(${localCreatedAt()})`)
    .orderBy(sql`DATE(${localCreatedAt()})`);
}

/**
 * Top products by quantity sold (for bar chart)
 */
export async function getRestaurantTopProductsChart(snackId: number, days: number = 30, limit: number = 10) {
  const db = await getDb();
  if (!db) return [];
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  startDate.setHours(0, 0, 0, 0);

  return await db
    .select({
      productName: orderItems.productName,
      totalQuantity: sum(orderItems.quantity).mapWith(Number),
      totalRevenue: sum(orderItems.subtotal).mapWith(Number),
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(
      and(
        eq(orders.snackId, snackId),
        sql`${orders.createdAt} >= ${startDate}`,
        countedOrder
      )
    )
    .groupBy(orderItems.productName)
    .orderBy(desc(sum(orderItems.quantity)))
    .limit(limit);
}

