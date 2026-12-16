import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { assertOwned } from "../tenant";
import { snackAdminProcedure, snackProcedure } from "./_procedures";

export const supplementsRouter = router({
  // Public: Get available supplements
  list: snackProcedure.query(async ({ ctx }) => {
    return await db.getSupplementsBySnackId(ctx.snack.id);
  }),

  // Public: Get available supplements only
  available: publicProcedure
    .input(z.object({ slug: z.string() }).optional())
    .query(async ({ input }) => {
      if (!input?.slug) {
        return [];
      }
      const snack = await db.getSnackBySlug(input.slug);
      if (!snack) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Snack not found' });
      }
      return await db.getAvailableSupplementsBySnackId(snack.id);
    }),

  // Public : liens produit → suppléments, pour savoir quels produits sont personnalisables
  links: publicProcedure
    .input(z.object({ slug: z.string().max(80) }))
    .query(async ({ input }) => {
      const snack = await db.getSnackBySlug(input.slug);
      if (!snack) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Snack not found' });
      }
      return await db.getSupplementLinksBySnack(snack.id);
    }),

  // Public: Get supplements for a product
  byProduct: publicProcedure
    .input(z.object({ productId: z.number() }))
    .query(async ({ input }) => {
      return await db.getSupplementsByProductId(input.productId);
    }),

  // Protected: Create supplement
  create: snackAdminProcedure
    .input(z.object({
      name: z.string().min(1),
      type: z.enum(["option", "sauce", "supplement"]).default("supplement"),
      price: z.number().int().min(0).max(100000),
      isAvailable: z.boolean().optional(),
      displayOrder: z.number().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const supplementId = await db.createSupplement({
        snackId: ctx.snack.id,
        ...input,
      });
      return { supplementId };
    }),

  // Protected: Update supplement
  update: snackAdminProcedure
    .input(z.object({
      id: z.number(),
      name: z.string().min(1).optional(),
      type: z.enum(["option", "sauce", "supplement"]).optional(),
      price: z.number().int().min(0).max(100000).optional(),
      isAvailable: z.boolean().optional(),
      displayOrder: z.number().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      await assertOwned("supplement", id, ctx.snack.id);
      await db.updateSupplement(id, data);
      return { success: true };
    }),

  // Protected: Delete supplement
  delete: snackAdminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertOwned("supplement", input.id, ctx.snack.id);
      await db.deleteSupplement(input.id);
      return { success: true };
    }),

  // Protected: Add supplement to product
  addToProduct: snackAdminProcedure
    .input(z.object({
      productId: z.number(),
      supplementId: z.number(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertOwned("product", input.productId, ctx.snack.id);
      await assertOwned("supplement", input.supplementId, ctx.snack.id);
      await db.addSupplementToProduct(input.productId, input.supplementId);
      return { success: true };
    }),

  // Protected: Remove supplement from product
  removeFromProduct: snackAdminProcedure
    .input(z.object({
      productId: z.number(),
      supplementId: z.number(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertOwned("product", input.productId, ctx.snack.id);
      await db.removeSupplementFromProduct(input.productId, input.supplementId);
      return { success: true };
    }),
});
