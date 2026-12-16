import { z } from "zod";
import { router } from "../_core/trpc";
import * as db from "../db";
import { snackAdminProcedure } from "./_procedures";

export const csvImportRouter = router({
  // Protected: Import products from CSV data
  products: snackAdminProcedure
    .input(z.object({
      rows: z.array(z.object({
        name: z.string().min(1),
        description: z.string().optional(),
        price: z.number().min(0),
        categoryName: z.string().min(1),
        isAvailable: z.boolean().default(true),
      })),
    }))
    .mutation(async ({ ctx, input }) => {
      // Get or create categories
      const existingCategories = await db.getCategoriesBySnackId(ctx.snack.id);
      const categoryMap = new Map(existingCategories.map(c => [c.name.toLowerCase(), c.id]));

      let productOrder = await db.nextProductOrder(ctx.snack.id);
      let created = 0;
      let errors: string[] = [];

      for (const row of input.rows) {
        try {
          let categoryId = categoryMap.get(row.categoryName.toLowerCase());

          if (!categoryId) {
            // Create category
            categoryId = await db.createCategory({
              snackId: ctx.snack.id,
              name: row.categoryName,
              displayOrder: categoryMap.size,
            });
            categoryMap.set(row.categoryName.toLowerCase(), categoryId);
          }

          await db.createProduct({
            snackId: ctx.snack.id,
            categoryId,
            name: row.name,
            description: row.description,
            price: row.price,
            isAvailable: row.isAvailable,
            displayOrder: productOrder++,
          });
          created++;
        } catch (e: any) {
          errors.push(`${row.name}: ${e.message}`);
        }
      }

      return { created, errors, total: input.rows.length };
    }),
});
