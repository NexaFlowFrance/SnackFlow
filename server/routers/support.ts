import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "../_core/cookies";
import { ENV } from "../_core/env";
import { passwordVersion, signSessionCookie } from "../_core/sessionToken";
import { protectedProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { multiOnlyProcedure, superAdminProcedure } from "./_procedures";
import { assertSlugFree, slugSchema } from "./snacks";
import { passwordSchema } from "./users";

/**
 * Console du super-administrateur (mode multi-établissements) :
 * créer et gérer les restaurants et les comptes, voir l'activité globale.
 */
export const supportRouter = router({
  // Get all snacks with owner info
  getAllSnacks: multiOnlyProcedure
    .query(async ({ ctx }) => {
      return await db.getAllSnacksWithOwners();
    }),

  // Get all users with snack info
  getAllUsers: multiOnlyProcedure
    .query(async ({ ctx }) => {

      const users = await db.getAllUsersWithSnacks();
      return users;
    }),

  // Get all orders across all snacks
  getAllOrders: multiOnlyProcedure
    .query(async ({ ctx }) => {

      const orders = await db.getAllOrdersWithSnacks();
      return orders;
    }),

  // Reset user password
  resetUserPassword: multiOnlyProcedure
    .input(z.object({
      userId: z.number().int(),
      newPassword: passwordSchema,
    }))
    .mutation(async ({ ctx, input }) => {
      await db.setUserPassword(input.userId, input.newPassword);
      return { success: true };
    }),

  // Delete user
  deleteUser: multiOnlyProcedure
    .input(z.object({
      userId: z.number(),
    }))
    .mutation(async ({ ctx, input }) => {

      if (input.userId === ctx.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Vous ne pouvez pas supprimer votre propre compte' });
      }
      const user = await db.getUserById(input.userId);
      if (user?.role === 'admin') {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Un compte administrateur ne peut pas être supprimé ici' });
      }

      await db.deleteUser(input.userId);
      return { success: true };
    }),

  // Delete snack
  deleteSnack: multiOnlyProcedure
    .input(z.object({
      snackId: z.number(),
    }))
    .mutation(async ({ ctx, input }) => {

      await db.deleteSnack(input.snackId);
      return { success: true };
    }),

  // Create user
  createUser: multiOnlyProcedure
    .input(z.object({
      name: z.string(),
      email: z.string().email(),
      password: passwordSchema,
      role: z.enum(['user', 'admin']).default('user'),
      snackId: z.number().nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      if (await db.getUserByEmail(input.email)) {
        throw new TRPCError({ code: 'CONFLICT', message: 'Un compte existe déjà avec cet email' });
      }
      const userId = await db.createUserWithPassword({
        name: input.name,
        email: input.email,
        password: input.password,
        role: input.role,
        snackId: input.snackId || null,
        loginMethod: 'local',
      });
      return { userId };
    }),

  // Update user
  updateUser: multiOnlyProcedure
    .input(z.object({
      userId: z.number(),
      name: z.string().optional(),
      email: z.string().email().optional(),
      role: z.enum(['user', 'admin']).optional(),
      snackId: z.number().nullable().optional(),
      password: passwordSchema.optional(),
    }))
    .mutation(async ({ ctx, input }) => {

      const { userId, password, ...updateData } = input;
      await db.updateUser(userId, updateData);

      if (password) {
        await db.setUserPassword(userId, password);
      }

      return { success: true };
    }),

  // Créer un restaurant
  createSnack: multiOnlyProcedure
    .input(z.object({
      name: z.string().trim().min(1).max(120),
      slug: slugSchema,
      email: z.string().email().nullable().optional(),
      phone: z.string().nullable().optional(),
      address: z.string().nullable().optional(),
      isActive: z.boolean().default(true),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertSlugFree(input.slug);
      return { snackId: await db.createSnack({ ...input, ownerId: ctx.user.id }) };
    }),

  // Update snack
  updateSnack: multiOnlyProcedure
    .input(z.object({
      snackId: z.number(),
      name: z.string().trim().min(1).max(120).optional(),
      slug: slugSchema.optional(),
      email: z.string().email().nullable().optional(),
      phone: z.string().nullable().optional(),
      address: z.string().nullable().optional(),
      isActive: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {

      const { snackId, ...updateData } = input;
      if (input.slug) await assertSlugFree(input.slug, snackId);
      await db.updateSnack(snackId, updateData);
      return { success: true };
    }),

  // ========================================================================
  // IA - Analyse photo de menu (GPT-4o Vision)
  // ========================================================================
  analyzeMenuPhoto: superAdminProcedure
    .input(z.object({
      base64Image: z.string(),
      mimeType: z.enum(["image/jpeg", "image/jpg", "image/png", "image/webp"]),
    }))
    .mutation(async ({ ctx, input }) => {

      if (!ENV.openAiApiKey) {
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message: 'OPENAI_API_KEY non configurée. Ajoutez-la dans vos variables d\'environnement.',
        });
      }

      const { analyzeMenuPhoto } = await import("../ai");
      const result = await analyzeMenuPhoto(input.base64Image, input.mimeType);
      return result;
    }),

  // ========================================================================
  // IA - Génération d'image produit (DALL-E 3)
  // ========================================================================
  generateProductImage: superAdminProcedure
    .input(z.object({
      productName: z.string(),
      productDescription: z.string(),
      category: z.string(),
      imageStyle: z.enum(["fastfood", "gastro", "bistrot", "brasserie", "trattoria", "mondial"]).default("fastfood"),
    }))
    .mutation(async ({ ctx, input }) => {

      if (!ENV.openAiApiKey) {
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message: 'OPENAI_API_KEY non configurée.',
        });
      }

      const { generateProductImage } = await import("../ai");
      const b64Image = await generateProductImage(
        input.productName,
        input.productDescription,
        input.category,
        input.imageStyle
      );

      // Upload immédiatement côté serveur → évite d'envoyer des blobs massifs dans createSnackWithMenu
      const { uploadImage } = await import("../imageUpload");
      const uploadResult = await uploadImage(b64Image, "image/png", "products");
      const imageUrl = uploadResult.success ? uploadResult.imageUrl : undefined;

      return { b64Image, imageUrl };
    }),

  // ========================================================================
  // Création rapide snack avec menu complet (utilisation post-wizard)
  // ========================================================================
  createSnackWithMenu: multiOnlyProcedure
    .input(z.object({
      // Infos snack
      name: z.string().min(1),
      slug: slugSchema,
      email: z.string().email().nullable().optional(),
      phone: z.string().nullable().optional(),
      address: z.string().nullable().optional(),
      logoBase64: z.string().optional(),
      logoMimeType: z.enum(["image/jpeg", "image/jpg", "image/png", "image/webp"]).optional(),
      // Menu items
      menuItems: z.array(z.object({
        name: z.string().min(1),
        description: z.string().optional(),
        price: z.number().min(0),
        category: z.string().min(1),
        imageUrl: z.string().optional(), // URL de l'image déjà uploadée (via generateProductImage)
      })),
      // User to associate
      ownerEmail: z.string().email().optional(),
      ownerName: z.string().optional(),
      ownerPassword: passwordSchema.optional(),
    }))
    .mutation(async ({ ctx, input }) => {

      try {
      const { uploadImage } = await import("../imageUpload");

      // 1. Uploader le logo si fourni
      let logoUrl: string | undefined;
      if (input.logoBase64 && input.logoMimeType) {
        const logoResult = await uploadImage(input.logoBase64, input.logoMimeType, "snacks");
        if (logoResult.success) {
          logoUrl = logoResult.imageUrl;
        }
      }

      // En mode standalone, on configure le restaurant existant plutôt que d'en créer un nouveau
      if (db.isStandaloneMode()) {
        const standaloneId = parseInt(process.env.STATIC_RESTAURANT_ID || '1');

        await db.updateSnack(standaloneId, {
          name: input.name,
          slug: input.slug,
          email: input.email ?? null,
          phone: input.phone ?? null,
          address: input.address ?? null,
          logoUrl: logoUrl ?? null,
          isActive: true,
        });

        // Associer l'admin au restaurant standalone
        await db.updateUserSnack(ctx.user.id, standaloneId);

        // Grouper les items par catégorie et créer catégories + produits
        const categoryMap = new Map<string, number>();
        const uniqueCategories = [...new Set(input.menuItems.map((i) => i.category))];
        for (let idx = 0; idx < uniqueCategories.length; idx++) {
          const catName = uniqueCategories[idx];
          try {
            const catId = await db.createCategory({ name: catName, snackId: standaloneId, displayOrder: idx });
            categoryMap.set(catName, catId);
          } catch (catErr) {
            console.error(`[createSnackWithMenu] Erreur création catégorie "${catName}":`, catErr);
            throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: `Erreur création catégorie "${catName}": ${catErr instanceof Error ? catErr.message : String(catErr)}` });
          }
        }

        let productOrder = 0;
        const createdProducts: Array<{ productId: number; name: string }> = [];
        for (const item of input.menuItems) {
          const catId = categoryMap.get(item.category);
          if (!catId) continue;
          const imageUrl: string | undefined = item.imageUrl ?? undefined;
          try {
            const productId = await db.createProduct({
              snackId: standaloneId, categoryId: catId, name: item.name,
              description: item.description ?? null, price: item.price, imageUrl,
              isAvailable: true, displayOrder: productOrder++,
              maxOptions: 0, maxSauces: 0, maxSupplements: 0,
            });
            createdProducts.push({ productId, name: item.name });
          } catch (prodErr) {
            console.error(`[createSnackWithMenu] Erreur création produit "${item.name}":`, prodErr);
            throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: `Erreur création produit "${item.name}": ${prodErr instanceof Error ? prodErr.message : String(prodErr)}` });
          }
        }

        return { snackId: standaloneId, ownerId: ctx.user.id, categoriesCreated: uniqueCategories.length, productsCreated: createdProducts.length, logoUrl };
      }

      // 2. Créer l'utilisateur propriétaire si ses informations sont fournies
      let ownerId = ctx.user.id;
      if (input.ownerEmail && input.ownerPassword) {
        const existingUser = await db.getUserByEmail(input.ownerEmail);
        if (existingUser) {
          // Utiliser l'utilisateur existant
          ownerId = existingUser.id;
        } else {
          try {
            ownerId = await db.createUserWithPassword({
              name: input.ownerName || input.ownerEmail,
              email: input.ownerEmail,
              password: input.ownerPassword,
              role: 'user',
              snackId: null,
              loginMethod: 'local',
            });
          } catch (userErr) {
            console.error(`[createSnackWithMenu] Erreur création utilisateur:`, userErr);
            throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: `Erreur création utilisateur: ${userErr instanceof Error ? userErr.message : String(userErr)}` });
          }
        }
      }

      // 3. Créer le restaurant
      await assertSlugFree(input.slug);

      let snackId: number;
      try {
        snackId = await db.createSnack({
          name: input.name,
          slug: input.slug,
          email: input.email ?? null,
          phone: input.phone ?? null,
          address: input.address ?? null,
          logoUrl: logoUrl ?? null,
          isActive: true,
          ownerId,
        });
      } catch (snackErr) {
        console.error(`[createSnackWithMenu] Erreur création snack:`, snackErr);
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: `Erreur création snack: ${snackErr instanceof Error ? snackErr.message : String(snackErr)}` });
      }

      // 4. Associer l'utilisateur au snack
      if (input.ownerEmail && ownerId !== ctx.user.id) {
        await db.updateUserSnack(ownerId, snackId);
      }

      // 5. Grouper les items par catégorie et créer catégories + produits
      const categoryMap = new Map<string, number>(); // name -> id
      const uniqueCategories = [...new Set(input.menuItems.map((i) => i.category))];

      for (let idx = 0; idx < uniqueCategories.length; idx++) {
        const catName = uniqueCategories[idx];
        try {
          const catId = await db.createCategory({
            name: catName,
            snackId,
            displayOrder: idx,
          });
          categoryMap.set(catName, catId);
        } catch (catErr) {
          console.error(`[createSnackWithMenu] Erreur création catégorie "${catName}":`, catErr);
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: `Erreur création catégorie "${catName}": ${catErr instanceof Error ? catErr.message : String(catErr)}` });
        }
      }

      // 6. Créer les produits
      const createdProducts: Array<{ productId: number; name: string }> = [];
      let productOrder = 0;

      for (const item of input.menuItems) {
        const catId = categoryMap.get(item.category);
        if (!catId) continue;

        // L'image a été uploadée au moment de la génération (generateProductImage)
        const imageUrl: string | undefined = item.imageUrl ?? undefined;

        try {
          const productId = await db.createProduct({
            snackId,
            categoryId: catId,
            name: item.name,
            description: item.description ?? null,
            price: item.price,
            imageUrl,
            isAvailable: true,
            displayOrder: productOrder++,
            maxOptions: 0,
            maxSauces: 0,
            maxSupplements: 0,
          });

          createdProducts.push({ productId, name: item.name });
        } catch (prodErr) {
          console.error(`[createSnackWithMenu] Erreur création produit "${item.name}":`, prodErr);
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: `Erreur création produit "${item.name}": ${prodErr instanceof Error ? prodErr.message : String(prodErr)}` });
        }
      }

      return {
        snackId,
        ownerId,
        categoriesCreated: uniqueCategories.length,
        productsCreated: createdProducts.length,
        logoUrl,
      };

      } catch (error) {
        // Re-throw TRPCErrors as-is
        if (error instanceof TRPCError) throw error;
        // Log and wrap unexpected errors with full detail
        console.error('[createSnackWithMenu] Erreur inattendue:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: `Erreur création restaurant: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }),

  // ========================================================================
  // Health Stats
  // ========================================================================
  getHealthStats: multiOnlyProcedure
    .query(async ({ ctx }) => {
      return await db.getHealthStats();
    }),

  // ========================================================================
  // Graphiques d'activité
  // ========================================================================
  getPlatformAnalytics: multiOnlyProcedure
    .input(z.object({ days: z.number().min(1).max(365).default(30) }))
    .query(async ({ ctx, input }) => {
      const [ordersByDay, revenueByRestaurant, statusRates] = await Promise.all([
        db.getPlatformOrdersByDay(input.days),
        db.getRevenueByRestaurant(input.days),
        db.getPlatformOrderStatusRates(input.days),
      ]);
      return { ordersByDay, revenueByRestaurant, statusRates };
    }),

  // ========================================================================
  // Anomaly Detection
  // ========================================================================
  getAnomalies: multiOnlyProcedure
    .input(z.object({ inactiveDaysThreshold: z.number().default(7) }))
    .query(async ({ ctx, input }) => {
      return await db.getAnomalies(input.inactiveDaysThreshold);
    }),

  // ========================================================================
  // Menu Templates
  // ========================================================================
  applyMenuTemplate: superAdminProcedure
    .input(z.object({
      snackId: z.number(),
      templateId: z.enum(['pizzeria', 'burger', 'kebab', 'sushi', 'brasserie']),
    }))
    .mutation(async ({ ctx, input }) => {
      await db.applyMenuTemplate(input.snackId, input.templateId);
      return { success: true };
    }),

  // ========================================================================
  // Impersonation
  // ========================================================================
  impersonate: multiOnlyProcedure
    .input(z.object({ userId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const targetUser = await db.getUserById(input.userId);
      if (!targetUser) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Utilisateur non trouvé' });
      }
      const sessionData = {
        id: targetUser.id,
        email: targetUser.email,
        name: targetUser.name,
        role: targetUser.role,
        snackId: targetUser.snackId,
        impersonatedBy: ctx.user.id,
      };
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.cookie(
        COOKIE_NAME,
        signSessionCookie({ ...sessionData, pv: passwordVersion(targetUser.password) }),
        cookieOptions,
      );
      return { success: true, user: sessionData };
    }),

  stopImpersonating: protectedProcedure
    .mutation(async ({ ctx }) => {
      // Retour au compte administrateur, uniquement pendant un véritable emprunt d'identité
      const adminId = ctx.session?.impersonatedBy;
      const masterUser = adminId ? await db.getUserById(adminId) : undefined;
      if (!masterUser || masterUser.role !== 'admin') {
        throw new TRPCError({ code: 'FORBIDDEN', message: "Aucun emprunt d'identité en cours" });
      }
      const sessionData = {
        id: masterUser.id,
        email: masterUser.email,
        name: masterUser.name,
        role: masterUser.role,
        snackId: masterUser.snackId,
      };
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.cookie(
        COOKIE_NAME,
        signSessionCookie({ ...sessionData, pv: passwordVersion(masterUser.password) }),
        cookieOptions,
      );
      return { success: true, user: sessionData };
    }),
});
