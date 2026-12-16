import { systemRouter } from "./_core/systemRouter";
import { router } from "./_core/trpc";
import { authRouter } from "./routers/auth";
import { categoriesRouter } from "./routers/categories";
import { csvImportRouter } from "./routers/csvImport";
import { emailConfigRouter } from "./routers/emailConfig";
import { loyaltyRouter } from "./routers/loyalty";
import { notificationsRouter } from "./routers/notifications";
import { openingHoursRouter } from "./routers/openingHours";
import { ordersRouter } from "./routers/orders";
import { paymentsRouter } from "./routers/payments";
import { prepDelayRouter } from "./routers/prepDelay";
import { privacyRouter } from "./routers/privacy";
import { productsRouter } from "./routers/products";
import { promoCodesRouter } from "./routers/promoCodes";
import { snacksRouter } from "./routers/snacks";
import { statisticsRouter } from "./routers/statistics";
import { supplementsRouter } from "./routers/supplements";
import { supportRouter } from "./routers/support";
import { teamRouter } from "./routers/team";
import { twoFactorRouter } from "./routers/twoFactor";
import { usersRouter } from "./routers/users";
import { variantsRouter } from "./routers/variants";

/**
 * API de SnackFlow (tRPC). Un fichier par domaine dans ./routers.
 * Les niveaux d'accès sont décrits dans ./routers/_procedures.ts.
 */
export const appRouter = router({
  system: systemRouter,
  auth: authRouter,
  users: usersRouter,
  team: teamRouter,

  // Restaurant et menu
  snacks: snacksRouter,
  openingHours: openingHoursRouter,
  prepDelay: prepDelayRouter,
  categories: categoriesRouter,
  products: productsRouter,
  variants: variantsRouter,
  supplements: supplementsRouter,
  csvImport: csvImportRouter,

  // Commandes
  orders: ordersRouter,
  payments: paymentsRouter,
  statistics: statisticsRouter,

  // Clients
  loyalty: loyaltyRouter,
  promoCodes: promoCodesRouter,
  notifications: notificationsRouter,
  emailConfig: emailConfigRouter,
  privacy: privacyRouter,

  // Compte et administration
  twoFactor: twoFactorRouter,
  support: supportRouter,
});

export type AppRouter = typeof appRouter;
