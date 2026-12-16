import { z } from "zod";
import { router } from "../_core/trpc";
import * as db from "../db";
import { snackProcedure } from "./_procedures";

export const prepDelayRouter = router({
  // Protected: Get current prep delay
  get: snackProcedure.query(async ({ ctx }) => {
    return { prepDelayMinutes: ctx.snack.prepDelayMinutes ?? 0 };
  }),

  // Protected: Update prep delay
  update: snackProcedure
    .input(z.object({ prepDelayMinutes: z.number().min(0).max(120) }))
    .mutation(async ({ ctx, input }) => {
      await db.updateSnack(ctx.snack.id, { prepDelayMinutes: input.prepDelayMinutes });
      return { success: true, prepDelayMinutes: input.prepDelayMinutes };
    }),
});
