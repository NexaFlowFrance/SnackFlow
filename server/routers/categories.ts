import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { assertAllOwned } from "../tenant";
import { snackAdminProcedure, snackProcedure } from "./_procedures";

export const categoriesRouter = router({
  // Protected: Get all categories for user's snack
  listAll: snackProcedure
    .query(async ({ ctx }) => {
      return await db.getCategoriesBySnackId(ctx.snack.id);
    }),

  // Public: Get categories by snack slug
  listBySnack: publicProcedure
    .input(z.object({ snackSlug: z.string() }))
    .query(async ({ input }) => {
      const snack = await db.getSnackBySlug(input.snackSlug);
      if (!snack) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Snack not found' });
      }
      return await db.getCategoriesBySnackId(snack.id);
    }),

  // Protected: Create category
  create: snackAdminProcedure
    .input(z.object({
      name: z.string().trim().min(1).max(80),
      description: z.string().trim().max(300).optional(),
      displayOrder: z.number().int().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      // Si displayOrder n'est pas fourni, utiliser le prochain disponible
      let displayOrder = input.displayOrder;
      if (displayOrder === undefined) {
        const existingCategories = await db.getCategoriesBySnackId(ctx.snack.id);
        displayOrder = existingCategories.length > 0
          ? Math.max(...existingCategories.map(c => c.displayOrder)) + 1
          : 0;
      }

      const categoryId = await db.createCategory({
        name: input.name,
        description: input.description,
        snackId: ctx.snack.id,
        displayOrder,
      });
      return { categoryId };
    }),

  // Protected: Update category
  update: snackAdminProcedure
    .input(z.object({
      id: z.number(),
      name: z.string().min(1).optional(),
      description: z.string().optional(),
      displayOrder: z.number().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;

      // Verify category belongs to user's snack
      const category = await db.getCategoryById(id);
      if (!category || category.snackId !== ctx.snack.id) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Category not found' });
      }

      await db.updateCategory(id, data);
      return { success: true };
    }),

  // Protected: Delete category
  delete: snackAdminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const category = await db.getCategoryById(input.id);
      if (!category || category.snackId !== ctx.snack.id) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Category not found' });
      }

      await db.deleteCategory(input.id);
      return { success: true };
    }),

  // Protected: Bulk reorder categories
  reorder: snackAdminProcedure
    .input(z.object({
      items: z.array(z.object({
        id: z.number(),
        displayOrder: z.number(),
      })),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAllOwned("category", input.items.map(i => i.id), ctx.snack.id);
      for (const item of input.items) {
        await db.updateCategory(item.id, { displayOrder: item.displayOrder });
      }
      return { success: true };
    }),
});
