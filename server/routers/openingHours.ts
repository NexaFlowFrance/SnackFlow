import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { assertOwned } from "../tenant";
import { snackAdminProcedure, snackProcedure } from "./_procedures";

export const openingHoursRouter = router({
  // Public: Get opening hours for snack by slug
  list: publicProcedure
    .input(z.object({ slug: z.string() }))
    .query(async ({ input }) => {
      const snack = await db.getSnackBySlug(input.slug);
      if (!snack) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Snack not found' });
      }
      return await db.getOpeningHoursBySnackId(snack.id);
    }),

  // Protected: Get opening hours for current user's snack
  listMine: snackProcedure.query(async ({ ctx }) => {
    return await db.getOpeningHoursBySnackId(ctx.snack.id);
  }),

  // Protected: Create opening hour
  create: snackAdminProcedure
    .input(z.object({
      dayOfWeek: z.number().min(0).max(6),
      openTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
      closeTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
      isClosed: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const hourId = await db.createOpeningHour({
        snackId: ctx.snack.id,
        ...input,
      });
      return { hourId };
    }),

  // Protected: Update opening hour
  update: snackAdminProcedure
    .input(z.object({
      id: z.number(),
      dayOfWeek: z.number().min(0).max(6).optional(),
      openTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).optional(),
      closeTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).optional(),
      isClosed: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      await assertOwned("openingHour", id, ctx.snack.id);
      await db.updateOpeningHour(id, data);
      return { success: true };
    }),

  // Protected: Delete opening hour
  delete: snackAdminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertOwned("openingHour", input.id, ctx.snack.id);
      await db.deleteOpeningHour(input.id);
      return { success: true };
    }),
});
