import { useState } from "react";
import { BarChart3, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { keepPreviousData } from "@tanstack/react-query";
import { ActivityCharts, type ActivityPoint } from "@/components/ActivityCharts";
import { EmptyState, Kpi, Meter, Page, PageHeader, PageLoader, PanelCard, Segmented } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { csvAmount, downloadCsv } from "@/lib/csv";
import { euro, plural } from "@/lib/format";
import { orderStatus, paymentLook } from "@/lib/orderStatus";
import { trpc, type RouterOutputs } from "@/lib/trpc";

type Analytics = RouterOutputs["statistics"]["analytics"];

const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const RANGES = [
  { value: "7", label: "7 jours" },
  { value: "30", label: "30 jours" },
  { value: "90", label: "3 mois" },
  { value: "365", label: "1 an" },
] as const;

const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Série continue : les jours sans vente comptent pour zéro ; par mois au-delà de trois mois. */
function activity(rows: Analytics["timeseries"], days: number): { data: ActivityPoint[]; bucket: "day" | "month" } {
  const byDay = new Map(rows.map(row => [String(row.date).slice(0, 10), row]));
  const points: ActivityPoint[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const key = isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i));
    const row = byDay.get(key);
    points.push({ key, revenue: row?.revenue ?? 0, orders: row?.orderCount ?? 0 });
  }
  if (days <= 92) return { data: points, bucket: "day" };
  const months = new Map<string, ActivityPoint>();
  for (const point of points) {
    const key = point.key.slice(0, 7);
    const month = months.get(key) ?? { key, revenue: 0, orders: 0 };
    months.set(key, { key, revenue: month.revenue + point.revenue, orders: month.orders + point.orders });
  }
  return { data: [...months.values()], bucket: "month" };
}

export default function Statistics() {
  const [range, setRange] = useState<(typeof RANGES)[number]["value"]>("30");
  const days = Number(range);
  const { data } = trpc.statistics.analytics.useQuery({ days }, { placeholderData: keepPreviousData, staleTime: 60_000 });

  return (
    <Page>
      <PageHeader title="Statistiques" description="Ce qui se vend, quand, et à quel rythme.">
        <Segmented label="Période" value={range} onChange={setRange} options={RANGES} />
      </PageHeader>
      {data ? <Content data={data} days={days} /> : <PageLoader />}
      <AccountingExport />
    </Page>
  );
}

function Content({ data, days }: { data: Analytics; days: number }) {
  const series = activity(data.timeseries, days);
  const revenue = data.timeseries.reduce((sum, row) => sum + (row.revenue ?? 0), 0);
  const orders = data.timeseries.reduce((sum, row) => sum + row.orderCount, 0);
  const bestDay = data.revenueByDay.reduce<Analytics["revenueByDay"][number] | null>((best, day) => ((day.revenue ?? 0) > (best?.revenue ?? 0) ? day : best), null);
  const average = data.processingTime?.avgMinutes;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi label="Chiffre d'affaires TTC" accent="#059669" value={euro(revenue)} hint={`${euro(Math.round(revenue / days))} par jour en moyenne`} />
        <Kpi label="Commandes" accent="#2563eb" value={orders.toLocaleString("fr-FR")} hint={bestDay ? `Meilleur jour : ${DAYS[bestDay.dayOfWeek]}` : undefined} />
        <Kpi label="Temps de traitement moyen" accent="#e8590c" value={average ? `${Math.round(Number(average))} min` : "—"} hint="de la commande à « prête »" />
        <Kpi label="Commandes refusées" accent="var(--brand)" value={`${data.refusalStats.refusalRate.toLocaleString("fr-FR")} %`} hint={`${data.refusalStats.refusedOrders} sur ${data.refusalStats.totalOrders}`} />
      </div>

      {orders === 0 ? (
        <PanelCard><EmptyState icon={BarChart3} title="Pas encore de vente sur cette période">Les statistiques se rempliront dès les premières commandes.</EmptyState></PanelCard>
      ) : (
        <>
          <PanelCard title="Chiffre d'affaires et commandes" description={series.bucket === "day" ? "Jour par jour" : "Mois par mois"}>
            <ActivityCharts data={series.data} bucket={series.bucket} />
          </PanelCard>
          <Heatmap rows={data.heatmap} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Ranking title="Meilleures ventes" description="Quantités vendues" rows={data.topProducts.map(p => ({ name: p.productName, value: p.totalQuantity ?? 0, detail: euro(p.totalRevenue ?? 0) }))} />
            <Ranking title="Chiffre d'affaires par catégorie" description="Avant remises et livraison" money rows={data.categoryRevenue.map(c => ({ name: c.categoryName, value: c.totalRevenue ?? 0, detail: plural(c.totalQuantity ?? 0, "article") }))} />
            <Ranking title="Les moins vendus" description="À mettre en avant, en promotion, ou à retirer de la carte" rows={data.worstProducts.map(p => ({ name: p.productName, value: p.totalQuantity, detail: euro(p.price) }))} />
            <Ranking title="Suppléments les plus demandés" description="Nombre de fois choisis" rows={data.supplementStats.map(s => ({ name: s.supplementName, value: s.totalQuantity ?? 0, detail: euro(s.totalRevenue ?? 0) }))} />
            {data.refusalStats.topReasons.length > 0 && (
              <Ranking title="Motifs de refus" description="Les plus fréquents" rows={data.refusalStats.topReasons.map(r => ({ name: r.reason ?? "Non précisé", value: r.count }))} />
            )}
          </div>
        </>
      )}
    </>
  );
}

function Ranking({ title, description, rows, money }: { title: string; description: string; rows: { name: string; value: number; detail?: string }[]; money?: boolean }) {
  const max = Math.max(0, ...rows.map(row => row.value));
  return (
    <PanelCard title={title} description={description}>
      {rows.length === 0 ? <p className="text-[13px] text-muted-foreground">Pas encore de données.</p> : (
        <ol className="space-y-3">
          {rows.map(row => (
            <li key={row.name}>
              <div className="mb-1.5 flex items-baseline gap-3 text-[13px]">
                <span className="min-w-0 flex-1 truncate">{row.name}</span>
                {row.detail && <span className="text-muted-foreground tabular-nums">{row.detail}</span>}
                <span className="min-w-9 text-right font-semibold tabular-nums">{money ? euro(row.value) : row.value.toLocaleString("fr-FR")}</span>
              </div>
              <Meter value={row.value} max={max} color="#2563eb" />
            </li>
          ))}
        </ol>
      )}
    </PanelCard>
  );
}

// Une seule teinte, du plus clair au plus foncé
const HEAT = ["#f1f3f6", "#dbe7fe", "#b4cffc", "#7fabf8", "#3f78ea", "#1d4ed8"];

/** Affluence par jour et par heure, aux heures où le restaurant reçoit des commandes. */
function Heatmap({ rows }: { rows: Analytics["heatmap"] }) {
  if (rows.length === 0) return null;
  const cells = new Map(rows.map(row => [`${row.dayOfWeek}-${row.hour}`, row]));
  const max = Math.max(...rows.map(row => row.orderCount));
  const first = Math.min(...rows.map(row => row.hour));
  const last = Math.max(...rows.map(row => row.hour));
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const step = (count: number) => (count === 0 ? 0 : Math.min(5, Math.ceil((count / max) * 5)));

  return (
    <PanelCard title="Affluence" description="Nombre de commandes par jour et par heure, pour prévoir vos équipes">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-separate border-spacing-[3px] text-xs">
          <thead>
            <tr><th className="w-20"><span className="sr-only">Jour</span></th>{hours.map(hour => <th key={hour} className="pb-1 font-normal text-muted-foreground">{hour} h</th>)}</tr>
          </thead>
          <tbody>
            {WEEK.map(day => (
              <tr key={day}>
                <th className="pr-2 text-left font-normal capitalize text-muted-foreground">{DAYS[day]}</th>
                {hours.map(hour => {
                  const cell = cells.get(`${day}-${hour}`);
                  const level = step(cell?.orderCount ?? 0);
                  return (
                    <td
                      key={hour}
                      title={cell ? `${DAYS[day]} ${hour} h : ${plural(cell.orderCount, "commande")}, ${euro(cell.revenue ?? 0)}` : undefined}
                      className="h-8 rounded text-center font-medium tabular-nums"
                      style={{ background: HEAT[level], color: level >= 4 ? "#fff" : "#334155" }}
                    >
                      {cell?.orderCount ?? ""}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PanelCard>
  );
}

function AccountingExport() {
  const now = new Date();
  const [startDate, setStartDate] = useState(isoDay(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [endDate, setEndDate] = useState(isoDay(now));
  const [loading, setLoading] = useState(false);
  const utils = trpc.useUtils();

  const download = async () => {
    setLoading(true);
    try {
      const orders = await utils.statistics.exportOrders.fetch({ startDate, endDate });
      if (orders.length === 0) {
        toast.error("Aucune commande sur cette période");
        return;
      }
      const rows = orders.map(o => [
        o.orderNumber, new Date(o.createdAt).toLocaleString("fr-FR"), o.customerName, o.customerPhone, o.customerEmail,
        orderStatus(o.status).label, o.orderType === "delivery" ? "Livraison" : "Retrait", paymentLook(o).label,
        csvAmount(o.totalAmount - o.deliveryCost), csvAmount(o.deliveryCost), csvAmount(o.totalAmount), o.notes,
      ]);
      const headers = ["N° commande", "Date", "Client", "Téléphone", "Email", "Statut", "Type", "Paiement", "Produits TTC", "Livraison TTC", "Total TTC", "Notes"];
      downloadCsv(`commandes_${startDate}_${endDate}`, headers, rows);
      toast.success(`${plural(orders.length, "commande exportée", "commandes exportées")}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export impossible");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PanelCard title="Export comptable" description="Toutes les commandes de la période, dans un fichier lisible par Excel ou LibreOffice">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="export-start">Du</Label>
          <Input id="export-start" type="date" value={startDate} max={endDate} onChange={e => setStartDate(e.target.value)} className="w-40" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="export-end">Au</Label>
          <Input id="export-end" type="date" value={endDate} min={startDate} onChange={e => setEndDate(e.target.value)} className="w-40" />
        </div>
        <Button variant="outline" onClick={download} disabled={loading || !startDate || !endDate}>
          {loading ? <Loader2 className="animate-spin" /> : <Download />}
          Télécharger le fichier CSV
        </Button>
      </div>
    </PanelCard>
  );
}
