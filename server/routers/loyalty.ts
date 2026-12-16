import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { assertOwned } from "../tenant";
import { snackAdminProcedure } from "./_procedures";

export const loyaltyRouter = router({
  // Configuration du programme de fidélité (admin)
  getProgram: snackAdminProcedure
    .query(async ({ ctx }) => {
      return await db.getLoyaltyProgram(ctx.snack.id);
    }),

  updateProgram: snackAdminProcedure
    .input(z.object({
      enabled: z.boolean(),
      name: z.string().min(1),
      description: z.string().optional(),
      pointsPerEuro: z.number().min(1).max(100),
      welcomePoints: z.number().min(0),
      minOrderAmount: z.number().min(0),
    }))
    .mutation(async ({ ctx, input }) => {
      await db.updateLoyaltyProgram(ctx.snack.id, input);
      return { success: true };
    }),

  // Récompenses (admin)
  getRewards: snackAdminProcedure
    .query(async ({ ctx }) => {
      return await db.getLoyaltyRewards(ctx.snack.id);
    }),

  createReward: snackAdminProcedure
    .input(z.object({
      name: z.string().min(1),
      description: z.string().optional(),
      pointsCost: z.number().min(1),
      type: z.enum(["discount", "free_product", "percentage"]),
      value: z.number().min(1),
      isActive: z.boolean().default(true),
    }))
    .mutation(async ({ ctx, input }) => {
      await db.createLoyaltyReward(ctx.snack.id, input);
      return { success: true };
    }),

  updateReward: snackAdminProcedure
    .input(z.object({
      id: z.number(),
      name: z.string().min(1).optional(),
      description: z.string().optional(),
      pointsCost: z.number().min(1).optional(),
      type: z.enum(["discount", "free_product", "percentage"]).optional(),
      value: z.number().min(1).optional(),
      isActive: z.boolean().optional(),
      displayOrder: z.number().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertOwned("loyaltyReward", input.id, ctx.snack.id);
      await db.updateLoyaltyReward(input.id, input);
      return { success: true };
    }),

  deleteReward: snackAdminProcedure
    .input(z.object({
      id: z.number(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertOwned("loyaltyReward", input.id, ctx.snack.id);
      await db.deleteLoyaltyReward(input.id);
      return { success: true };
    }),

  // Clients fidèles (admin - vue d'ensemble)
  getCustomers: snackAdminProcedure
    .query(async ({ ctx }) => {
      return await db.getLoyaltyCustomers(ctx.snack.id);
    }),

  // Client consulte son solde (public - par email)
  getCustomerBalance: publicProcedure
    .input(z.object({
      snackId: z.number().int(),
      email: z.string().trim().email().max(320),
    }))
    .query(async ({ input }) => {
      const [customer, program, rewards] = await Promise.all([
        db.getCustomerLoyalty(input.snackId, input.email),
        db.getLoyaltyProgram(input.snackId),
        db.getLoyaltyRewards(input.snackId),
      ]);

      return {
        customer: customer
          ? { points: customer.points, totalEarned: customer.totalEarned, ordersCount: customer.ordersCount }
          : null,
        program: program
          ? { enabled: program.enabled, name: program.name, description: program.description, pointsPerEuro: program.pointsPerEuro }
          : null,
        rewards: rewards
          .filter(r => r.isActive)
          .map(r => ({ id: r.id, name: r.name, description: r.description, pointsCost: r.pointsCost, type: r.type, value: r.value })),
      };
    }),
});
