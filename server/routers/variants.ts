import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { assertOwned } from "../tenant";
import { snackAdminProcedure, snackProcedure } from "./_procedures";

export const variantsRouter = router({
  // Public : variantes proposées aux clients (tailles, formats…)
  listBySnack: publicProcedure
    .input(z.object({ snackSlug: z.string().max(80) }))
    .query(async ({ input }) => {
      const snack = await db.getSnackBySlug(input.snackSlug);
      if (!snack) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Snack not found' });
      }
      const all = await db.getVariantsBySnackProducts(snack.id);
      return all.filter(v => v.isAvailable);
    }),

  // Protected: List all variants for current snack's products
  list: snackProcedure.query(async ({ ctx }) => {
    return await db.getVariantsBySnackProducts(ctx.snack.id);
  }),

  // Protected: List variants for a specific product
  byProduct: snackProcedure
    .input(z.object({ productId: z.number() }))
    .query(async ({ ctx, input }) => {
      // Verify product belongs to snack
      const product = await db.getProductById(input.productId);
      if (!product || product.snackId !== ctx.snack.id) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Product not found' });
      }
      return await db.getVariantsByProductId(input.productId);
    }),

  // Protected: Create variant
  create: snackAdminProcedure
    .input(z.object({
      productId: z.number(),
      name: z.string().trim().min(1).max(60),
      priceModifier: z.number().int().min(-1000000).max(1000000).default(0),
      displayOrder: z.number().default(0),
      isAvailable: z.boolean().default(true),
    }))
    .mutation(async ({ ctx, input }) => {
      const product = await db.getProductById(input.productId);
      if (!product || product.snackId !== ctx.snack.id) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Product not found' });
      }
      const id = await db.createProductVariant(input);
      return { id };
    }),

  // Protected: Update variant
  update: snackAdminProcedure
    .input(z.object({
      id: z.number(),
      name: z.string().min(1).optional(),
      priceModifier: z.number().int().min(-1000000).max(1000000).optional(),
      displayOrder: z.number().optional(),
      isAvailable: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      await assertOwned("variant", id, ctx.snack.id);
      await db.updateProductVariant(id, data);
      return { success: true };
    }),

  // Protected: Delete variant
  delete: snackAdminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertOwned("variant", input.id, ctx.snack.id);
      await db.deleteProductVariant(input.id);
      return { success: true };
    }),
});
