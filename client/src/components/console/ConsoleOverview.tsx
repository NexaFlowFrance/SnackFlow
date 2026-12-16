import { useState } from "react";
import { CircleCheck, ShoppingBag, Store } from "lucide-react";
import { ActivityCharts, type ActivityPoint } from "@/components/ActivityCharts";
import { CardLink, EmptyState, Kpi, Meter, PageHeader, PageLoader, PanelCard, Segmented, StatusPill, trend } from "@/components/panel";
import { StatusBars } from "@/components/StatusBars";
import { euro, plural, shortDateTime } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import { AnomalyList } from "./Anomalies";

const PERIODS = [
  { value: "7", label: "7 jours" },
  { value: "30", label: "30 jours" },
  { value: "90", label: "90 jours" },
] as const;

/** Tous les jours de la période, y compris ceux sans commande. */
function fillDays(days: number, data: { date: string; revenue: number; orderCount: number }[]): ActivityPoint[] {
  const byDay = new Map(data.map(d => [String(d.date).slice(0, 10), d]));
  return Array.from({ length: days }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (days - 1 - index));
    const key = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, "0")).join("-");
    return { key, revenue: byDay.get(key)?.revenue ?? 0, orders: byDay.get(key)?.orderCount ?? 0 };
  });
}

export function ConsoleOverview() {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["value"]>("30");
  const days = Number(period);
  const { data: stats } = trpc.support.getHealthStats.useQuery();
  const { data: activity } = trpc.support.getPlatformAnalytics.useQuery({ days });
  const { data: anomalies = [] } = trpc.support.getAnomalies.useQuery({ inactiveDaysThreshold: 7 });
  const { data: orders = [] } = trpc.support.getAllOrders.useQuery();

  if (!stats) return <PageLoader />;
  const best = activity?.revenueByRestaurant[0]?.revenue ?? 0;

  return (
    <>
      <PageHeader title="Vue d'ensemble" description="L'activité de tous vos établissements">
        <Segmented label="Période" value={period} onChange={setPeriod} options={PERIODS} />
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi label="Ventes du mois" value={euro(stats.revenueThisMonth)} hint={`Mois dernier : ${euro(stats.revenueLastMonth)}`} accent="#059669" />
        <Kpi label="Commandes du mois" value={stats.ordersThisMonth} hint={`Mois dernier : ${stats.ordersLastMonth}`} accent="#2563eb" />
        <Kpi label="Restaurants actifs" value={`${stats.activeSnacks} / ${stats.totalSnacks}`} hint={stats.inactiveSnacks > 0 ? plural(stats.inactiveSnacks, "suspendu") : "Tous prennent des commandes"} accent="#7c3aed" />
        <Kpi label="Ventes depuis le début" value={euro(stats.totalRevenue)} hint={plural(stats.totalOrders, "commande")} accent="#d97706" />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-3">
        <PanelCard title="Activité" description={`${days} derniers jours`} className="xl:col-span-2">
          {activity && <ActivityCharts data={fillDays(days, activity.ordersByDay)} bucket="day" />}
        </PanelCard>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <PanelCard title="Ventes par restaurant">
            {activity?.revenueByRestaurant.length ? (
              <ul className="space-y-3">
                {activity.revenueByRestaurant.slice(0, 6).map(row => (
                  <li key={row.snackId} className="space-y-1.5 text-[13px]">
                    <div className="flex justify-between gap-3"><span className="truncate font-medium">{row.snackName}</span><span className="tabular-nums">{euro(row.revenue)}</span></div>
                    <Meter value={row.revenue} max={best} color="#059669" />
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={Store} title="Aucune vente sur la période" />}
          </PanelCard>
          <PanelCard title="Répartition des statuts"><StatusBars statuses={activity?.statusRates ?? []} /></PanelCard>
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-3">
        <PanelCard title="Dernières commandes" className="xl:col-span-2" action={<CardLink href="/support-dashboard#orders">Tout voir</CardLink>} bodyClassName="p-0 pt-4">
          {orders.length === 0 ? <EmptyState icon={ShoppingBag} title="Aucune commande pour l'instant" /> : (
            <ul className="divide-y border-t">
              {orders.slice(0, 8).map(order => (
                <li key={order.id} className="flex items-center gap-3 px-5 py-2.5 text-[13px]">
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{order.snackName}</span><span className="block truncate text-xs text-muted-foreground">{order.orderNumber} · {order.customerName} · {shortDateTime(order.createdAt)}</span></span>
                  <StatusPill status={order.status} />
                  <span className="w-20 text-right font-semibold tabular-nums">{euro(order.totalAmount)}</span>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>
        <PanelCard title="À surveiller" action={anomalies.length > 0 && <CardLink href="/support-dashboard#anomalies">Tout voir</CardLink>} bodyClassName="p-0 pt-4">
          {anomalies.length === 0 ? <EmptyState icon={CircleCheck} title="Aucune anomalie" /> : <AnomalyList anomalies={anomalies.slice(0, 5)} />}
        </PanelCard>
      </div>
    </>
  );
}
