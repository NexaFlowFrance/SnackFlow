import { and, desc, eq, gte, lt, notInArray, sql, count, sum, min } from "drizzle-orm";
import { orderItems, orders } from "../drizzle/schema";
import { getDb, HIDDEN_ORDER_STATUSES, localCreatedAt, UNCOUNTED_ORDER_STATUSES } from "./db";

/** Synthèse de l'activité affichée en haut du tableau de bord, pour la période choisie. */

export const OVERVIEW_PERIODS = ["day", "week", "month", "year", "all"] as const;
export type OverviewPeriod = (typeof OVERVIEW_PERIODS)[number];
export type Bucket = "hour" | "day" | "month";

const DAY_MS = 24 * 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Début de la période en cours, et même intervalle dans la période précédente :
 * le 18 du mois, on compare du 1er au 18 avec le mois d'avant, pas avec le mois entier.
 */
export function periodRange(period: OverviewPeriod, now: Date) {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();

  if (period === "all") return { start: null, previousStart: null, previousEnd: null };

  let start: Date;
  let previousStart: Date;
  let previousEnd: Date;
  const sameTime = (year: number, month: number, day: number) => {
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(day, lastDay), now.getHours(), now.getMinutes(), now.getSeconds());
  };

  if (period === "day") {
    start = new Date(y, m, d);
    previousStart = new Date(y, m, d - 1);
    previousEnd = new Date(y, m, d - 1, now.getHours(), now.getMinutes(), now.getSeconds());
  } else if (period === "week") {
    const sinceMonday = (now.getDay() + 6) % 7;
    start = new Date(y, m, d - sinceMonday);
    previousStart = new Date(y, m, d - sinceMonday - 7);
    previousEnd = new Date(y, m, d - 7, now.getHours(), now.getMinutes(), now.getSeconds());
  } else if (period === "month") {
    start = new Date(y, m, 1);
    previousStart = new Date(y, m - 1, 1);
    previousEnd = sameTime(previousStart.getFullYear(), previousStart.getMonth(), d);
  } else {
    start = new Date(y, 0, 1);
    previousStart = new Date(y - 1, 0, 1);
    previousEnd = sameTime(y - 1, m, d);
  }
  return { start, previousStart, previousEnd };
}

/** Finesse du graphique : heures pour un jour, jours pour un mois, mois au-delà. */
export function bucketFor(period: OverviewPeriod, start: Date, now: Date): Bucket {
  if (period === "day") return "hour";
  if (period === "year") return "month";
  if (period === "all") return now.getTime() - start.getTime() <= 62 * DAY_MS ? "day" : "month";
  return "day";
}

/** Toutes les cases du graphique, y compris celles sans commande. */
export function bucketKeys(bucket: Bucket, start: Date, now: Date, firstHour = 0): string[] {
  const keys: string[] = [];
  if (bucket === "hour") {
    for (let h = Math.min(firstHour, now.getHours()); h <= now.getHours(); h++) keys.push(pad(h));
  } else if (bucket === "day") {
    for (let i = 0; ; i++) {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      if (day > now) break;
      keys.push(`${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`);
    }
  } else {
    for (let i = 0; ; i++) {
      const month = new Date(start.getFullYear(), start.getMonth() + i, 1);
      if (month > now) break;
      keys.push(`${month.getFullYear()}-${pad(month.getMonth() + 1)}`);
    }
  }
  return keys;
}

const BUCKET_FORMAT: Record<Bucket, string> = { hour: "HH24", day: "YYYY-MM-DD", month: "YYYY-MM" };

export async function getOverview(snackId: number, period: OverviewPeriod, now = new Date()) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const range = periodRange(period, now);
  const ofSnack = eq(orders.snackId, snackId);
  const counted = notInArray(orders.status, UNCOUNTED_ORDER_STATUSES);

  let start = range.start;
  if (!start) {
    const [first] = await db.select({ at: min(orders.createdAt) }).from(orders).where(and(ofSnack, counted));
    start = first?.at ?? now;
  }
  const inPeriod = gte(orders.createdAt, start);
  const bucket = bucketFor(period, start, now);
  const bucketKey = sql<string>`TO_CHAR(${localCreatedAt()}, ${sql.raw(`'${BUCKET_FORMAT[bucket]}'`)})`;
  const channel = sql<string>`CASE WHEN ${orders.isManual} THEN 'counter' ELSE ${orders.orderType} END`;

  const totals = { revenue: sum(orders.totalAmount).mapWith(Number), orders: count() };

  const [[current], previousRows, seriesRows, statuses, channels, topProducts] = await Promise.all([
    db.select(totals).from(orders).where(and(ofSnack, counted, inPeriod)),
    range.previousStart && range.previousEnd
      ? db.select(totals).from(orders).where(and(ofSnack, counted, gte(orders.createdAt, range.previousStart), lt(orders.createdAt, range.previousEnd)))
      : Promise.resolve([]),
    db.select({ key: bucketKey.as("key"), ...totals }).from(orders).where(and(ofSnack, counted, inPeriod)).groupBy(sql`1`),
    db.select({ status: orders.status, count: count() }).from(orders)
      .where(and(ofSnack, inPeriod, notInArray(orders.status, HIDDEN_ORDER_STATUSES))).groupBy(orders.status),
    db.select({ channel: channel.as("channel"), ...totals }).from(orders).where(and(ofSnack, counted, inPeriod)).groupBy(sql`1`),
    db.select({
      name: orderItems.productName,
      quantity: sum(orderItems.quantity).mapWith(Number),
      revenue: sum(orderItems.subtotal).mapWith(Number),
    }).from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(and(ofSnack, counted, inPeriod))
      .groupBy(orderItems.productName).orderBy(desc(sum(orderItems.quantity))).limit(6),
  ]);

  const summary = (row?: { revenue: number | null; orders: number }) => {
    const revenue = row?.revenue ?? 0;
    const orderCount = row?.orders ?? 0;
    return { revenue, orders: orderCount, average: orderCount > 0 ? Math.round(revenue / orderCount) : 0 };
  };

  const byKey = new Map(seriesRows.map(row => [row.key, row]));
  const firstHour = Math.min(10, ...seriesRows.map(row => (bucket === "hour" ? Number(row.key) : 10)));
  const series = bucketKeys(bucket, start, now, firstHour).map(key => ({
    key,
    revenue: byKey.get(key)?.revenue ?? 0,
    orders: byKey.get(key)?.orders ?? 0,
  }));

  return {
    period,
    bucket,
    current: summary(current),
    previous: range.previousStart ? summary(previousRows[0]) : null,
    series,
    statuses,
    channels: channels.map(row => ({ channel: row.channel, revenue: row.revenue ?? 0, orders: row.orders })),
    topProducts: topProducts.map(row => ({ ...row, quantity: row.quantity ?? 0, revenue: row.revenue ?? 0 })),
  };
}
