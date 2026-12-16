import { serial, integer, text, boolean, timestamp, pgTable, index, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

/**
 * Core user table backing auth flow.
 * Extended with snackId for multi-tenant isolation and role management.
 */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  openId: text("openId").unique(),
  name: text("name"),
  email: text("email").unique(),
  password: text("password"), // For local authentication
  loginMethod: text("loginMethod"),
  role: text("role").default("user").notNull(),
  snackId: integer("snackId"), // Association to snack for employees/admins

  // 2FA fields
  twoFactorSecret: text("twoFactorSecret"), // TOTP secret
  twoFactorEnabled: boolean("twoFactorEnabled").default(false).notNull(),

  // Login security / lockout fields
  failedLoginAttempts: integer("failedLoginAttempts").default(0).notNull(),
  lockedUntil: timestamp("lockedUntil"),
  lastFailedLogin: timestamp("lastFailedLogin"),

  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
}, (table) => ({
  snackIdIdx: index("users_snackId_idx").on(table.snackId),
}));

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Snacks table - represents each restaurant/snack establishment
 * Multi-tenant architecture: each snack has isolated data
 */
export const snacks = pgTable("snacks", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(), // URL-friendly identifier
  description: text("description"),
  address: text("address"),
  phone: text("phone"),
  email: text("email"),
  logoUrl: text("logoUrl"),

  // Informations légales
  siret: text("siret"), // Numéro SIRET
  tva: text("tva"), // Numéro TVA intracommunautaire
  legalName: text("legalName"), // Raison sociale
  legalText: text("legalText"), // Mentions légales personnalisées (HTML/texte)
  cguText: text("cguText"), // Conditions générales d'utilisation/vente (HTML/texte)

  isActive: boolean("isActive").default(true).notNull(),
  ownerId: integer("ownerId").notNull(), // Reference to users table (admin who created the snack)

  // Paiement en ligne : chaque restaurant choisit son prestataire et saisit ses propres clés
  // paymentProvider : "none" | "stancer" | "stripe" | "mollie" | "payplug" | "sumup"
  paymentProvider: text("paymentProvider").default("none").notNull(),
  // paymentMode : "onsite" (sur place uniquement) | "online" (en ligne obligatoire) | "choice" (au choix du client)
  paymentMode: text("paymentMode").default("onsite").notNull(),
  paymentSecretKey: text("paymentSecretKey"), // Clé secrète du prestataire (chiffrée AES-256-GCM)
  paymentPublicKey: text("paymentPublicKey"), // Identifiant public (clé publique Stancer, code marchand SumUp…)

  // Gestion des créneaux de retrait
  maxOrdersPerSlot: integer("maxOrdersPerSlot").default(5).notNull(),

  // Refus automatique des commandes non validées après N minutes (0 = jamais)
  autoRefuseMinutes: integer("autoRefuseMinutes").default(10).notNull(),

  // Délai de préparation dynamique (en minutes, affiché au client)
  prepDelayMinutes: integer("prepDelayMinutes").default(0).notNull(),

  // Thème de couleurs pour la page client
  themeColor: text("themeColor").default("#fb575d"),

  // Livraison
  deliveryEnabled: boolean("deliveryEnabled").default(false).notNull(),
  deliveryMaxKm: integer("deliveryMaxKm").default(5).notNull(),
  deliveryBasePrice: integer("deliveryBasePrice").default(200).notNull(),
  deliveryPricePerKm: integer("deliveryPricePerKm").default(100).notNull(),
  deliveryMinOrder: integer("deliveryMinOrder").default(1000).notNull(),
  restaurantLat: text("restaurantLat"),
  restaurantLng: text("restaurantLng"),

  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
}, (table) => ({
  ownerIdIdx: index("snacks_ownerId_idx").on(table.ownerId),
}));

export type Snack = typeof snacks.$inferSelect;
export type InsertSnack = typeof snacks.$inferInsert;

/**
 * Categories table - product categorization (Kebab, Frites, Boissons, Desserts, etc.)
 */
export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  snackId: integer("snackId").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  displayOrder: integer("displayOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
}, (table) => ({
  snackIdIdx: index("categories_snackId_idx").on(table.snackId),
}));

export type Category = typeof categories.$inferSelect;
export type InsertCategory = typeof categories.$inferInsert;

/**
 * Products table - items available for order
 */
export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  snackId: integer("snackId").notNull(),
  categoryId: integer("categoryId").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  price: integer("price").notNull(), // Price in cents to avoid decimal issues
  imageUrl: text("imageUrl"),
  isAvailable: boolean("isAvailable").default(true).notNull(),
  displayOrder: integer("displayOrder").default(0).notNull(),
  maxOptions: integer("maxOptions").default(0).notNull(),
  maxSauces: integer("maxSauces").default(0).notNull(),
  maxSupplements: integer("maxSupplements").default(0).notNull(),

  // Promotions temporaires / Plats du jour
  promoPrice: integer("promoPrice"),
  promoStartDate: timestamp("promoStartDate"),
  promoEndDate: timestamp("promoEndDate"),
  isDailySpecial: boolean("isDailySpecial").default(false).notNull(),

  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
}, (table) => ({
  snackIdIdx: index("products_snackId_idx").on(table.snackId),
  categoryIdIdx: index("products_categoryId_idx").on(table.categoryId),
}));

export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;

/**
 * Orders table - customer orders
 */
export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  snackId: integer("snackId").notNull(),
  orderNumber: text("orderNumber").notNull(),
  customerName: text("customerName").notNull(),
  customerPhone: text("customerPhone"),
  customerEmail: text("customerEmail"),
  pickupTime: timestamp("pickupTime").notNull(),
  // status : "awaiting_payment" | "pending" | "validated" | "preparing" | "ready" | "refused" | "cancelled"
  status: text("status").default("pending").notNull(),
  totalAmount: integer("totalAmount").notNull(), // Total in cents
  notes: text("notes"),
  refusalReason: text("refusalReason"),
  // Paiement en ligne (page hébergée par le prestataire : aucune carte ne transite par SnackFlow)
  paymentProvider: text("paymentProvider"), // null = paiement sur place
  // paymentStatus : "none" | "pending" | "paid" | "refunded" | "refund_failed" | "failed"
  paymentStatus: text("paymentStatus").default("none").notNull(),
  paymentId: text("paymentId"), // Identifiant de la session de paiement chez le prestataire
  paymentRef: text("paymentRef"), // Référence de transaction utilisée pour le remboursement
  paymentUrl: text("paymentUrl"), // Page de paiement (pour reprendre un paiement interrompu)
  orderType: text("orderType").default("pickup").notNull(),
  deliveryAddress: text("deliveryAddress"),
  deliveryCost: integer("deliveryCost").default(0).notNull(),
  // Code promo appliqué (la remise est déjà déduite de totalAmount)
  promoCodeId: integer("promoCodeId"),
  discountAmount: integer("discountAmount").default(0).notNull(),
  // Récompense fidélité échangée (la remise est déjà déduite de totalAmount)
  loyaltyRewardId: integer("loyaltyRewardId"),
  loyaltyPointsSpent: integer("loyaltyPointsSpent").default(0).notNull(),
  loyaltyDiscount: integer("loyaltyDiscount").default(0).notNull(),
  // Commande saisie par le restaurant (téléphone, comptoir) plutôt que par le client
  isManual: boolean("isManual").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
}, (table) => ({
  snackIdIdx: index("orders_snackId_idx").on(table.snackId),
  statusIdx: index("orders_status_idx").on(table.status),
  orderNumberIdx: index("orders_orderNumber_idx").on(table.orderNumber),
  snackIdCreatedAtIdx: index("orders_snackId_createdAt_idx").on(table.snackId, table.createdAt),
  snackIdStatusCreatedAtIdx: index("orders_snackId_status_createdAt_idx").on(table.snackId, table.status, table.createdAt),
  snackIdPickupTimeIdx: index("orders_snackId_pickupTime_idx").on(table.snackId, table.pickupTime),
}));

export type Order = typeof orders.$inferSelect;
export type InsertOrder = typeof orders.$inferInsert;

/**
 * OrderItems table - individual items in an order
 */
export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: integer("orderId").notNull(),
  productId: integer("productId").notNull(),
  productName: text("productName").notNull(),
  quantity: integer("quantity").notNull(),
  unitPrice: integer("unitPrice").notNull(),
  subtotal: integer("subtotal").notNull(),
  isPrepared: boolean("isPrepared").default(false).notNull(),
  comment: text("comment"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  orderIdIdx: index("order_items_orderId_idx").on(table.orderId),
  productIdIdx: index("order_items_productId_idx").on(table.productId),
}));

export type OrderItem = typeof orderItems.$inferSelect;
export type InsertOrderItem = typeof orderItems.$inferInsert;

/**
 * OpeningHours table - heures d'ouverture du snack
 */
export const openingHours = pgTable("opening_hours", {
  id: serial("id").primaryKey(),
  snackId: integer("snackId").notNull(),
  dayOfWeek: integer("dayOfWeek").notNull(), // 0=Dimanche, 1=Lundi, ..., 6=Samedi
  openTime: text("openTime").notNull(), // Format "HH:MM" ex: "09:00"
  closeTime: text("closeTime").notNull(), // Format "HH:MM" ex: "22:00"
  isClosed: boolean("isClosed").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
}, (table) => ({
  snackIdIdx: index("opening_hours_snackId_idx").on(table.snackId),
  dayIdx: index("opening_hours_day_idx").on(table.dayOfWeek),
}));

export type OpeningHour = typeof openingHours.$inferSelect;
export type InsertOpeningHour = typeof openingHours.$inferInsert;

/**
 * Supplements table - suppléments disponibles (fromage, sauce, etc.)
 */
export const supplements = pgTable("supplements", {
  id: serial("id").primaryKey(),
  snackId: integer("snackId").notNull(),
  name: text("name").notNull(),
  type: text("type").default("supplement").notNull(),
  price: integer("price").notNull(),
  isAvailable: boolean("isAvailable").default(true).notNull(),
  displayOrder: integer("displayOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
}, (table) => ({
  snackIdIdx: index("supplements_snackId_idx").on(table.snackId),
}));

export type Supplement = typeof supplements.$inferSelect;
export type InsertSupplement = typeof supplements.$inferInsert;

/**
 * ProductSupplements table - liaison many-to-many entre produits et suppléments
 */
export const productSupplements = pgTable("product_supplements", {
  id: serial("id").primaryKey(),
  productId: integer("productId").notNull(),
  supplementId: integer("supplementId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  productIdIdx: index("product_supplements_productId_idx").on(table.productId),
  supplementIdIdx: index("product_supplements_supplementId_idx").on(table.supplementId),
}));

export type ProductSupplement = typeof productSupplements.$inferSelect;
export type InsertProductSupplement = typeof productSupplements.$inferInsert;

/**
 * OrderItemSupplements table - suppléments sélectionnés pour chaque item de commande
 */
export const orderItemSupplements = pgTable("order_item_supplements", {
  id: serial("id").primaryKey(),
  orderItemId: integer("orderItemId").notNull(),
  supplementName: text("supplementName").notNull(),
  supplementPrice: integer("supplementPrice").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  orderItemIdIdx: index("order_item_supplements_orderItemId_idx").on(table.orderItemId),
}));

export type OrderItemSupplement = typeof orderItemSupplements.$inferSelect;
export type InsertOrderItemSupplement = typeof orderItemSupplements.$inferInsert;

/**
 * ProductVariants table - variantes de produit (taille S/M/L, cuisson, base)
 */
export const productVariants = pgTable("product_variants", {
  id: serial("id").primaryKey(),
  productId: integer("productId").notNull(),
  name: text("name").notNull(),
  priceModifier: integer("priceModifier").default(0).notNull(),
  displayOrder: integer("displayOrder").default(0).notNull(),
  isAvailable: boolean("isAvailable").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  productIdIdx: index("product_variants_productId_idx").on(table.productId),
}));

export type ProductVariant = typeof productVariants.$inferSelect;
export type InsertProductVariant = typeof productVariants.$inferInsert;

// ============================================================================
// RELATIONS
// ============================================================================

export const usersRelations = relations(users, ({ one }) => ({
  snack: one(snacks, {
    fields: [users.snackId],
    references: [snacks.id],
  }),
}));

export const snacksRelations = relations(snacks, ({ one, many }) => ({
  owner: one(users, {
    fields: [snacks.ownerId],
    references: [users.id],
  }),
  categories: many(categories),
  products: many(products),
  orders: many(orders),
  openingHours: many(openingHours),
  supplements: many(supplements),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  snack: one(snacks, {
    fields: [categories.snackId],
    references: [snacks.id],
  }),
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  snack: one(snacks, {
    fields: [products.snackId],
    references: [snacks.id],
  }),
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  orderItems: many(orderItems),
  productSupplements: many(productSupplements),
  variants: many(productVariants),
}));

export const productVariantsRelations = relations(productVariants, ({ one }) => ({
  product: one(products, {
    fields: [productVariants.productId],
    references: [products.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  snack: one(snacks, {
    fields: [orders.snackId],
    references: [snacks.id],
  }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one, many }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
  supplements: many(orderItemSupplements),
}));

export const openingHoursRelations = relations(openingHours, ({ one }) => ({
  snack: one(snacks, {
    fields: [openingHours.snackId],
    references: [snacks.id],
  }),
}));

export const supplementsRelations = relations(supplements, ({ one, many }) => ({
  snack: one(snacks, {
    fields: [supplements.snackId],
    references: [snacks.id],
  }),
  productSupplements: many(productSupplements),
}));

export const productSupplementsRelations = relations(productSupplements, ({ one }) => ({
  product: one(products, {
    fields: [productSupplements.productId],
    references: [products.id],
  }),
  supplement: one(supplements, {
    fields: [productSupplements.supplementId],
    references: [supplements.id],
  }),
}));

export const orderItemSupplementsRelations = relations(orderItemSupplements, ({ one }) => ({
  orderItem: one(orderItems, {
    fields: [orderItemSupplements.orderItemId],
    references: [orderItems.id],
  }),
}));

// ============================================================================
// LOYALTY SYSTEM - Programme de fidélité par restaurant
// ============================================================================

export const loyaltyPrograms = pgTable("loyalty_programs", {
  id: serial("id").primaryKey(),
  snackId: integer("snackId").notNull().unique(),
  enabled: boolean("enabled").default(false).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  pointsPerEuro: integer("pointsPerEuro").default(10).notNull(),
  welcomePoints: integer("welcomePoints").default(0).notNull(),
  minOrderAmount: integer("minOrderAmount").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
}, (table) => ({
  snackIdIdx: index("loyalty_programs_snackId_idx").on(table.snackId),
}));

export type LoyaltyProgram = typeof loyaltyPrograms.$inferSelect;
export type InsertLoyaltyProgram = typeof loyaltyPrograms.$inferInsert;

export const loyaltyRewards = pgTable("loyalty_rewards", {
  id: serial("id").primaryKey(),
  snackId: integer("snackId").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  pointsCost: integer("pointsCost").notNull(),
  type: text("type").notNull(), // "discount" | "free_product" | "percentage"
  value: integer("value").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  displayOrder: integer("displayOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
}, (table) => ({
  snackIdIdx: index("loyalty_rewards_snackId_idx").on(table.snackId),
}));

export type LoyaltyReward = typeof loyaltyRewards.$inferSelect;
export type InsertLoyaltyReward = typeof loyaltyRewards.$inferInsert;

export const customerLoyalty = pgTable("customer_loyalty", {
  id: serial("id").primaryKey(),
  snackId: integer("snackId").notNull(),
  customerEmail: text("customerEmail").notNull(),
  customerPhone: text("customerPhone"),
  customerName: text("customerName").notNull(),
  points: integer("points").default(0).notNull(),
  totalEarned: integer("totalEarned").default(0).notNull(),
  totalSpent: integer("totalSpent").default(0).notNull(),
  ordersCount: integer("ordersCount").default(0).notNull(),
  lastOrderAt: timestamp("lastOrderAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
}, (table) => ({
  snackIdEmailIdx: index("customer_loyalty_snackId_email_idx").on(table.snackId, table.customerEmail),
  snackIdIdx: index("customer_loyalty_snackId_idx").on(table.snackId),
}));

export type CustomerLoyalty = typeof customerLoyalty.$inferSelect;
export type InsertCustomerLoyalty = typeof customerLoyalty.$inferInsert;

export const loyaltyTransactions = pgTable("loyalty_transactions", {
  id: serial("id").primaryKey(),
  customerLoyaltyId: integer("customerLoyaltyId").notNull(),
  snackId: integer("snackId").notNull(),
  orderId: integer("orderId"),
  points: integer("points").notNull(),
  type: text("type").notNull(), // "earn" | "redeem" | "welcome" | "adjust"
  description: text("description").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  customerLoyaltyIdIdx: index("loyalty_transactions_customerLoyaltyId_idx").on(table.customerLoyaltyId),
  snackIdIdx: index("loyalty_transactions_snackId_idx").on(table.snackId),
  orderIdIdx: index("loyalty_transactions_orderId_idx").on(table.orderId),
}));

export type LoyaltyTransaction = typeof loyaltyTransactions.$inferSelect;
export type InsertLoyaltyTransaction = typeof loyaltyTransactions.$inferInsert;

// Loyalty Relations
export const loyaltyProgramsRelations = relations(loyaltyPrograms, ({ one, many }) => ({
  snack: one(snacks, {
    fields: [loyaltyPrograms.snackId],
    references: [snacks.id],
  }),
  rewards: many(loyaltyRewards),
  customers: many(customerLoyalty),
}));

export const loyaltyRewardsRelations = relations(loyaltyRewards, ({ one }) => ({
  snack: one(snacks, {
    fields: [loyaltyRewards.snackId],
    references: [snacks.id],
  }),
  program: one(loyaltyPrograms, {
    fields: [loyaltyRewards.snackId],
    references: [loyaltyPrograms.snackId],
  }),
}));

export const customerLoyaltyRelations = relations(customerLoyalty, ({ one, many }) => ({
  snack: one(snacks, {
    fields: [customerLoyalty.snackId],
    references: [snacks.id],
  }),
  program: one(loyaltyPrograms, {
    fields: [customerLoyalty.snackId],
    references: [loyaltyPrograms.snackId],
  }),
  transactions: many(loyaltyTransactions),
}));

export const loyaltyTransactionsRelations = relations(loyaltyTransactions, ({ one }) => ({
  customerLoyalty: one(customerLoyalty, {
    fields: [loyaltyTransactions.customerLoyaltyId],
    references: [customerLoyalty.id],
  }),
  order: one(orders, {
    fields: [loyaltyTransactions.orderId],
    references: [orders.id],
  }),
}));

// ============================================================================
// PROMO CODES - Codes promotionnels par restaurant
// ============================================================================

export const promoCodes = pgTable("promo_codes", {
  id: serial("id").primaryKey(),
  snackId: integer("snackId").notNull(),
  code: text("code").notNull(),
  description: text("description"),
  type: text("type").notNull(), // "percentage" | "discount"
  value: integer("value").notNull(),
  usageLimit: integer("usageLimit"),
  usagePerCustomer: integer("usagePerCustomer").default(1).notNull(),
  usedCount: integer("usedCount").default(0).notNull(),
  minOrderAmount: integer("minOrderAmount").default(0).notNull(),
  validFrom: timestamp("validFrom").notNull(),
  validUntil: timestamp("validUntil"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
}, (table) => ({
  snackIdIdx: index("promo_codes_snackId_idx").on(table.snackId),
  codeIdx: index("promo_codes_code_idx").on(table.code),
  snackIdCodeIdx: index("promo_codes_snackId_code_idx").on(table.snackId, table.code),
}));

export type PromoCode = typeof promoCodes.$inferSelect;
export type InsertPromoCode = typeof promoCodes.$inferInsert;

export const promoCodeUsage = pgTable("promo_code_usage", {
  id: serial("id").primaryKey(),
  promoCodeId: integer("promoCodeId").notNull(),
  orderId: integer("orderId").notNull(),
  snackId: integer("snackId").notNull(),
  customerEmail: text("customerEmail").notNull(),
  discountAmount: integer("discountAmount").notNull(),
  usedAt: timestamp("usedAt").defaultNow().notNull(),
}, (table) => ({
  promoCodeIdIdx: index("promo_code_usage_promoCodeId_idx").on(table.promoCodeId),
  orderIdIdx: index("promo_code_usage_orderId_idx").on(table.orderId),
  snackIdIdx: index("promo_code_usage_snackId_idx").on(table.snackId),
  customerEmailIdx: index("promo_code_usage_customerEmail_idx").on(table.customerEmail),
}));

export type PromoCodeUsage = typeof promoCodeUsage.$inferSelect;
export type InsertPromoCodeUsage = typeof promoCodeUsage.$inferInsert;

export const promoCodesRelations = relations(promoCodes, ({ one, many }) => ({
  snack: one(snacks, {
    fields: [promoCodes.snackId],
    references: [snacks.id],
  }),
  usages: many(promoCodeUsage),
}));

export const promoCodeUsageRelations = relations(promoCodeUsage, ({ one }) => ({
  promoCode: one(promoCodes, {
    fields: [promoCodeUsage.promoCodeId],
    references: [promoCodes.id],
  }),
  order: one(orders, {
    fields: [promoCodeUsage.orderId],
    references: [orders.id],
  }),
}));

// ============================================================================
// RGPD - Marketing Opt-out
// ============================================================================

export const marketingOptOuts = pgTable("marketing_opt_outs", {
  id: serial("id").primaryKey(),
  snackId: integer("snackId").notNull(),
  customerEmail: text("customerEmail").notNull(),
  optedOutAt: timestamp("optedOutAt").defaultNow().notNull(),
  reason: text("reason"),
}, (table) => ({
  snackIdIdx: index("marketing_opt_outs_snackId_idx").on(table.snackId),
  emailIdx: index("marketing_opt_outs_email_idx").on(table.customerEmail),
  snackEmailIdx: index("marketing_opt_outs_snack_email_idx").on(table.snackId, table.customerEmail),
}));

export const marketingOptOutsRelations = relations(marketingOptOuts, ({ one }) => ({
  snack: one(snacks, {
    fields: [marketingOptOuts.snackId],
    references: [snacks.id],
  }),
}));

// ============================================================================
// EMAIL CONFIGURATION per restaurant
// ============================================================================

export const emailConfigs = pgTable("email_configs", {
  id: serial("id").primaryKey(),
  snackId: integer("snackId").notNull(),
  provider: text("provider").default("default").notNull(),

  smtpHost: text("smtpHost"),
  smtpPort: integer("smtpPort"),
  smtpSecure: boolean("smtpSecure").default(true),
  smtpUser: text("smtpUser"),
  smtpPassword: text("smtpPassword"), // Encrypted with AES-256-GCM

  apiKey: text("apiKey"), // For Resend, SendGrid, etc. (encrypted)

  fromEmail: text("fromEmail").notNull(),
  fromName: text("fromName").notNull(),
  replyToEmail: text("replyToEmail"),

  isActive: boolean("isActive").default(false).notNull(),
  lastTestedAt: timestamp("lastTestedAt"),
  testStatus: text("testStatus"),

  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
}, (table) => ({
  snackIdIdx: index("email_configs_snackId_idx").on(table.snackId),
}));

export const emailConfigsRelations = relations(emailConfigs, ({ one }) => ({
  snack: one(snacks, {
    fields: [emailConfigs.snackId],
    references: [snacks.id],
  }),
}));
