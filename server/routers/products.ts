import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { effectiveProductPrice, isPromoActive } from "../pricing";
import { assertAllOwned } from "../tenant";
import { snackAdminProcedure, snackProcedure } from "./_procedures";

export const productsRouter = router({
  // Public: Get available products by snack slug
  listBySnack: publicProcedure
    .input(z.object({ snackSlug: z.string() }))
    .query(async ({ input }) => {
      const snack = await db.getSnackBySlug(input.snackSlug);
      if (!snack) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Snack not found' });
      }
      // Le prix affiché au client tient compte des promotions en cours
      const now = new Date();
      const list = await db.getAvailableProductsBySnackId(snack.id);
      return list.map(product => ({
        ...product,
        promoActive: isPromoActive(product, now),
        effectivePrice: effectiveProductPrice(product, now),
      }));
    }),

  // Protected: Get all products (including unavailable) for management
  listAll: snackProcedure.query(async ({ ctx }) => {
    return await db.getProductsBySnackId(ctx.snack.id);
  }),

  // Protected: Create product
  create: snackAdminProcedure
    .input(z.object({
      categoryId: z.number(),
      name: z.string().min(1),
      description: z.string().optional(),
      price: z.number().int().min(0).max(1000000), // en centimes
      imageUrl: z.string().optional(),
      isAvailable: z.boolean().default(true),
      displayOrder: z.number().optional(),
      maxOptions: z.number().min(0).default(0).optional(),
      maxSauces: z.number().min(0).default(0).optional(),
      maxSupplements: z.number().min(0).default(0).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      // Verify category belongs to user's snack
      const category = await db.getCategoryById(input.categoryId);
      if (!category || category.snackId !== ctx.snack.id) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Category not found' });
      }

      const productId = await db.createProduct({
        ...input,
        displayOrder: input.displayOrder ?? (await db.nextProductOrder(ctx.snack.id)),
        snackId: ctx.snack.id,
      });
      return { productId };
    }),

  // Protected: Update product
  update: snackAdminProcedure
    .input(z.object({
      id: z.number(),
      categoryId: z.number().optional(),
      name: z.string().min(1).optional(),
      description: z.string().optional(),
      price: z.number().int().min(0).max(1000000).optional(),
      imageUrl: z.string().optional(),
      isAvailable: z.boolean().optional(),
      displayOrder: z.number().optional(),
      maxOptions: z.number().min(0).optional(),
      maxSauces: z.number().min(0).optional(),
      maxSupplements: z.number().min(0).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;

      // Verify product belongs to user's snack
      const product = await db.getProductById(id);
      if (!product || product.snackId !== ctx.snack.id) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Product not found' });
      }

      // If updating category, verify it belongs to the same snack
      if (data.categoryId) {
        const category = await db.getCategoryById(data.categoryId);
        if (!category || category.snackId !== ctx.snack.id) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Category not found' });
        }
      }

      await db.updateProduct(id, data);
      return { success: true };
    }),

  // Protected: Delete product
  delete: snackAdminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const product = await db.getProductById(input.id);
      if (!product || product.snackId !== ctx.snack.id) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Product not found' });
      }

      await db.deleteProduct(input.id);
      return { success: true };
    }),

  // Protected: Toggle product availability (quick stock management)
  toggleAvailability: snackProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const product = await db.getProductById(input.id);
      if (!product || product.snackId !== ctx.snack.id) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Product not found' });
      }

      await db.updateProduct(input.id, { isAvailable: !product.isAvailable });
      return { isAvailable: !product.isAvailable };
    }),

  // Protected: Upload product image
  uploadImage: snackAdminProcedure
    .input(z.object({
      base64Data: z.string(),
      mimeType: z.enum(["image/jpeg", "image/jpg", "image/png", "image/webp"]),
    }))
    .mutation(async ({ input }) => {
      const { uploadImage } = await import("../imageUpload");
      const result = await uploadImage(input.base64Data, input.mimeType, "products");

      if (!result.success) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: result.error || 'Erreur lors de l\'upload'
        });
      }

      return { imageUrl: result.imageUrl };
    }),

  // Protected: Update product promo / daily special
  updatePromo: snackAdminProcedure
    .input(z.object({
      id: z.number(),
      promoPrice: z.number().int().min(0).max(1000000).nullable(),
      promoStartDate: z.string().nullable(),
      promoEndDate: z.string().nullable(),
      isDailySpecial: z.boolean(),
    }))
    .mutation(async ({ ctx, input }) => {
      const product = await db.getProductById(input.id);
      if (!product || product.snackId !== ctx.snack.id) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Product not found' });
      }
      if (input.promoPrice !== null && input.promoPrice >= product.price) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Le prix promo doit être inférieur au prix normal' });
      }

      await db.updateProduct(input.id, {
        promoPrice: input.promoPrice,
        promoStartDate: input.promoStartDate ? new Date(input.promoStartDate) : null,
        promoEndDate: input.promoEndDate ? new Date(input.promoEndDate) : null,
        isDailySpecial: input.isDailySpecial,
      });
      return { success: true };
    }),

  // Protected: Bulk reorder products
  reorder: snackAdminProcedure
    .input(z.object({
      items: z.array(z.object({
        id: z.number(),
        displayOrder: z.number(),
      })),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAllOwned("product", input.items.map(i => i.id), ctx.snack.id);
      for (const item of input.items) {
        await db.updateProduct(item.id, { displayOrder: item.displayOrder });
      }
      return { success: true };
    }),
});
