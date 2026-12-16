import { z } from "zod";
import { router } from "../_core/trpc";
import * as db from "../db";
import { getOverview, OVERVIEW_PERIODS } from "../overview";
import { snackProcedure } from "./_procedures";

const daysInput = z.object({ days: z.number().int().min(1).max(365).default(30) });

export const statisticsRouter = router({
  /** Tableau de bord : activité sur la période choisie, comparée à la précédente. */
  overview: snackProcedure
    .input(z.object({ period: z.enum(OVERVIEW_PERIODS) }))
    .query(({ ctx, input }) => getOverview(ctx.snack.id, input.period)),

  /** Page Statistiques : courbes, affluence, produits. */
  analytics: snackProcedure.input(daysInput).query(async ({ ctx, input: { days } }) => {
    const id = ctx.snack.id;
    const [timeseries, topProducts, worstProducts, categoryRevenue, supplementStats, revenueByDay, heatmap, processingTime, refusalStats] =
      await Promise.all([
        db.getRestaurantDailyTimeseries(id, days),
        db.getRestaurantTopProductsChart(id, days, 10),
        db.getWorstProducts(id, 5, days),
        db.getCategoryRevenue(id, days),
        db.getSupplementStats(id, days),
        db.getRevenueByDayOfWeek(id, days),
        db.getRevenueHeatmap(id, days),
        db.getAverageProcessingTime(id, days),
        db.getRefusalStats(id, days),
      ]);
    return { timeseries, topProducts, worstProducts, categoryRevenue, supplementStats, revenueByDay, heatmap, processingTime, refusalStats };
  }),

  /** Page Clients : clients fidèles et meilleurs clients. */
  customers: snackProcedure.input(daysInput).query(({ ctx, input }) => db.getCustomerAnalytics(ctx.snack.id, input.days)),

  /** Export comptable des commandes. */
  exportOrders: snackProcedure
    .input(z.object({ startDate: z.string(), endDate: z.string() }))
    .query(async ({ ctx, input }) => {
      const start = new Date(input.startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(input.endDate);
      end.setHours(23, 59, 59, 999);
      return await db.getOrdersForExport(ctx.snack.id, start, end);
    }),
});
