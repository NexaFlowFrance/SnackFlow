import { useState } from "react";
import { BarChart3, BellRing, CheckCircle2, ChefHat, CircleDollarSign, Minus, PackageX, Plus, Receipt, RefreshCw, TriangleAlert, type LucideIcon } from "lucide-react";
import { keepPreviousData } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { ActivityCharts } from "@/components/ActivityCharts";
import { GettingStarted } from "@/components/GettingStarted";
import { CardLink, EmptyState, IconTile, Kpi, Meter, Page, PageHeader, PanelCard, Pill, Segmented, StatusPill, tableBody, tableHead, trend } from "@/components/panel";
import { StatusBars } from "@/components/StatusBars";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { elapsed, euro, plural, shortDateTime } from "@/lib/format";
import { CHANNELS, channelOf, orderStatus } from "@/lib/orderStatus";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { cn } from "@/lib/utils";

type Orders = RouterOutputs["orders"]["list"];
type Overview = RouterOutputs["statistics"]["overview"];
type Period = Overview["period"];

const PERIODS = [
  { value: "day", label: "Aujourd'hui", sentence: "aujourd'hui", previous: "vs hier à la même heure" },
  { value: "week", label: "Semaine", sentence: "cette semaine", previous: "vs semaine précédente à date" },
  { value: "month", label: "Mois", sentence: "ce mois-ci", previous: "vs mois précédent à date" },
  { value: "year", label: "Année", sentence: "cette année", previous: "vs année précédente à date" },
  { value: "all", label: "Tout", sentence: "depuis le début", previous: "depuis le début" },
] as const;

const KITCHEN = ["pending", "validated", "preparing"];

export default function Dashboard() {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const [period, setPeriod] = useState<Period>(() => {
    const saved = localStorage.getItem("dashboard-period");
    return PERIODS.find(p => p.value === saved)?.value ?? "month";
  });
  const choice = PERIODS.find(p => p.value === period)!;

  const { data: snack } = trpc.snacks.current.useQuery();
  const { data: orders } = trpc.orders.list.useQuery(undefined, { refetchInterval: 15_000 });
  const overview = trpc.statistics.overview.useQuery({ period }, { refetchInterval: 30_000, placeholderData: keepPreviousData });
  const data = overview.data;

  const changePeriod = (value: Period) => {
    localStorage.setItem("dashboard-period", value);
    setPeriod(value);
  };

  const kitchen = orders?.filter(order => KITCHEN.includes(order.status)) ?? [];
  const late = kitchen.filter(order => new Date(order.pickupTime).getTime() < Date.now()).length;

  return (
    <Page>
      <PageHeader title={user?.name ? `Bonjour ${user.name}` : "Bonjour"} description={`Voici l'activité de ${snack?.name || "votre restaurant"} ${choice.sentence}.`}>
        <Segmented label="Période" value={period} onChange={changePeriod} options={PERIODS} />
        <Button
          variant="outline"
          size="icon"
          aria-label="Actualiser"
          className="hidden sm:inline-flex"
          onClick={() => Promise.all([utils.statistics.overview.invalidate(), utils.orders.list.invalidate()])}
        >
          <RefreshCw className={cn(overview.isFetching && "animate-spin")} />
        </Button>
      </PageHeader>

      <GettingStarted />
      {orders && <Attention orders={orders} autoRefuseMinutes={snack?.autoRefuseMinutes ?? 0} />}

      {!data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[118px] rounded-xl" />)}</div>
          <Skeleton className="h-[440px] rounded-xl" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Kpi label="Commandes" accent="#2563eb" value={data.current.orders.toLocaleString("fr-FR")} delta={trend(data.current.orders, data.previous?.orders)} hint={choice.previous} />
            <Kpi label="Chiffre d'affaires TTC" accent="#059669" value={euro(data.current.revenue)} delta={trend(data.current.revenue, data.previous?.revenue)} hint={choice.previous} />
            <Kpi label="Panier moyen" accent="#e8590c" value={euro(data.current.average)} delta={trend(data.current.average, data.previous?.average)} hint={choice.previous} />
            <Kpi
              label="En cuisine"
              accent="var(--brand)"
              value={kitchen.length}
              hint={late > 0 ? <span className="font-medium text-red-600">{late} en retard sur l'heure prévue</span> : "en ce moment"}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <PanelCard
              className="xl:col-span-2"
              title="Chiffre d'affaires et commandes"
              description={`${plural(data.current.orders, "commande")} · ${euro(data.current.revenue)}`}
            >
              {data.current.orders > 0 ? <ActivityCharts data={data.series} bucket={data.bucket} /> : (
                <EmptyState icon={BarChart3} title="Pas encore de commande sur cette période">Les graphiques se rempliront dès les premières ventes.</EmptyState>
              )}
            </PanelCard>
            <div className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
              <Statuses statuses={data.statuses} />
              <TopProducts products={data.topProducts} />
            </div>
          </div>

          <Channels channels={data.channels} total={data.current.revenue} kitchen={kitchen} />
        </>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <RecentOrders orders={orders ?? []} />
        <Kitchen orders={kitchen} />
      </div>
    </Page>
  );
}

/** Ce qui demande une action : affiché seulement quand il y a quelque chose à faire. */
function Attention({ orders, autoRefuseMinutes }: { orders: Orders; autoRefuseMinutes: number }) {
  const { data: products } = trpc.products.listAll.useQuery();
  const pending = orders.filter(order => order.status === "pending").sort((a, b) => a.id - b.id);
  const refunds = orders.filter(order => order.paymentStatus === "refund_failed");
  const missing = products?.filter(product => !product.isAvailable) ?? [];
  const urgent = autoRefuseMinutes > 0
    ? pending.filter(order => Date.now() - new Date(order.updatedAt).getTime() > autoRefuseMinutes * 30_000).length
    : 0;

  const cards = [
    pending.length > 0 && (
      <AttentionCard key="pending" icon={BellRing} tint="bg-red-50 text-red-600" title={`${plural(pending.length, "commande")} à valider`} urgent={urgent} action="Traiter" href="/orders">
        {pending.slice(0, 2).map(order => (
          <p key={order.id} className="truncate">
            <span className="font-medium text-foreground">{order.orderNumber}</span> {order.customerName} · {euro(order.totalAmount)}{" "}
            <span className="font-semibold text-red-600">{elapsed(order.createdAt)}</span>
          </p>
        ))}
        {pending.length > 2 && <p>et {plural(pending.length - 2, "autre")}</p>}
      </AttentionCard>
    ),
    refunds.length > 0 && (
      <AttentionCard key="refunds" icon={CircleDollarSign} tint="bg-red-50 text-red-600" title={`${plural(refunds.length, "remboursement")} à faire à la main`} action="Voir" href={`/order-detail/${refunds[0].id}`}>
        <p className="truncate">{refunds.map(order => order.orderNumber).join(", ")} : à rembourser depuis votre compte de paiement</p>
      </AttentionCard>
    ),
    missing.length > 0 && (
      <AttentionCard key="missing" icon={PackageX} tint="bg-amber-50 text-amber-600" title={`${plural(missing.length, "produit")} en rupture`} action="Gérer la carte" href="/manage">
        <p className="line-clamp-2">{missing.map(product => product.name).join(", ")}</p>
      </AttentionCard>
    ),
  ].filter(Boolean);

  if (cards.length === 0) return null;
  return <div className={cn("grid gap-4", cards.length > 1 && "lg:grid-cols-2")}>{cards}</div>;
}

function AttentionCard({ icon, tint, title, urgent = 0, action, href, children }: {
  icon: LucideIcon; tint: string; title: string; urgent?: number; action: string; href: string; children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
      <IconTile icon={icon} className={cn("self-start", tint)} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          {title}
          {urgent > 0 && <Pill icon={TriangleAlert} className="bg-red-50 text-red-700 ring-red-200">{plural(urgent, "urgente")}</Pill>}
        </p>
        <div className="mt-0.5 space-y-0.5 text-[13px] text-muted-foreground">{children}</div>
      </div>
      <Button variant="outline" size="sm" asChild>
        <Link href={href}>{action}</Link>
      </Button>
    </div>
  );
}

function Statuses({ statuses }: { statuses: Overview["statuses"] }) {
  return (
    <PanelCard title="Répartition des statuts" description={plural(statuses.reduce((sum, s) => sum + s.count, 0), "commande reçue", "commandes reçues")}>
      <StatusBars statuses={statuses} />
    </PanelCard>
  );
}

function TopProducts({ products }: { products: Overview["topProducts"] }) {
  return (
    <PanelCard title="Meilleures ventes" action={<CardLink href="/statistics">Détails</CardLink>}>
      {products.length === 0 ? <p className="text-[13px] text-muted-foreground">Aucune vente sur cette période.</p> : (
        <ol className="space-y-2.5">
          {products.map((product, index) => (
            <li key={product.name} className="flex items-center gap-3 text-[13px]">
              <span className="w-4 text-right font-medium tabular-nums text-muted-foreground">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate">{product.name}</span>
              <span className="text-muted-foreground tabular-nums">{euro(product.revenue)}</span>
              <span className="w-9 text-right font-semibold tabular-nums">{product.quantity}</span>
            </li>
          ))}
        </ol>
      )}
    </PanelCard>
  );
}

function Channels({ channels, total, kitchen }: { channels: Overview["channels"]; total: number; kitchen: Orders }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {CHANNELS.map(look => {
        const row = channels.find(c => c.channel === look.key) ?? { revenue: 0, orders: 0 };
        const mine = kitchen.filter(order => channelOf(order) === look.key);
        const waiting = mine.filter(order => order.status === "pending").length;
        return (
          <div key={look.key} className="rounded-xl border bg-card p-5">
            <div className="flex items-center gap-3">
              <IconTile icon={look.icon} className={cn("size-8", look.tint)} />
              <h2 className="flex-1 truncate text-sm font-semibold">{look.label}</h2>
              <span className="text-xs text-muted-foreground">{total > 0 ? Math.round((row.revenue / total) * 100) : 0} % du CA</span>
            </div>
            <p className="mb-3 mt-3 flex items-baseline gap-2">
              <span className="text-xl font-semibold tracking-tight tabular-nums">{euro(row.revenue)}</span>
              <span className="text-[13px] text-muted-foreground">{plural(row.orders, "commande")}</span>
            </p>
            <Meter value={row.revenue} max={total} color={look.color} />
            <p className="mt-3 flex gap-4 text-[13px] text-muted-foreground">
              <span><strong className="font-semibold text-foreground">{waiting}</strong> à valider</span>
              <span><strong className="font-semibold text-foreground">{mine.length - waiting}</strong> en cours</span>
            </p>
          </div>
        );
      })}
    </div>
  );
}

function RecentOrders({ orders }: { orders: Orders }) {
  const [, navigate] = useLocation();
  return (
    <PanelCard className="xl:col-span-2" title="Commandes récentes" description="Les dernières commandes, tous canaux confondus" action={<CardLink href="/orders#historique">Voir toutes</CardLink>} bodyClassName="p-0 pt-4">
      {orders.length === 0 ? (
        <EmptyState icon={Receipt} title="Aucune commande pour l'instant">Elles s'afficheront ici dès leur arrivée.</EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap">
            <thead className={tableHead}>
              <tr className="border-y"><th>N° commande</th><th>Client</th><th>Statut</th><th className="text-right">Montant</th><th className="text-right">Date</th></tr>
            </thead>
            <tbody className={tableBody}>
              {orders.slice(0, 8).map(order => (
                <tr key={order.id} onClick={() => navigate(`/order-detail/${order.id}`)} className="cursor-pointer hover:bg-slate-50">
                  <td className="font-medium"><Link href={`/order-detail/${order.id}`} onClick={e => e.stopPropagation()}>{order.orderNumber}</Link></td>
                  <td>{order.customerName}</td>
                  <td><StatusPill status={order.status} /></td>
                  <td className="text-right font-medium tabular-nums">{euro(order.totalAmount)}</td>
                  <td className="text-right tabular-nums text-muted-foreground">{shortDateTime(order.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PanelCard>
  );
}

/** Charge de la cuisine et délai annoncé aux clients. */
function Kitchen({ orders }: { orders: Orders }) {
  const utils = trpc.useUtils();
  const { data: delay } = trpc.prepDelay.get.useQuery();
  const update = trpc.prepDelay.update.useMutation({
    onSuccess: () => {
      utils.prepDelay.get.invalidate();
      toast.success("Délai de préparation mis à jour");
    },
    onError: error => toast.error(error.message),
  });
  const minutes = delay?.prepDelayMinutes ?? 0;
  const items = (list: Orders) => list.reduce((sum, order) => sum + order.items.reduce((n, item) => n + (item.isPrepared ? 0 : item.quantity), 0), 0);
  const most = Math.max(1, ...KITCHEN.map(status => orders.filter(order => order.status === status).length));

  return (
    <PanelCard title="Charge en cuisine" description={orders.length > 0 ? `${plural(items(orders), "article")} à préparer` : "Rien en attente"} action={<CardLink href="/orders">Ouvrir</CardLink>}>
      <div className="space-y-4">
        {orders.length === 0 ? (
          <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-[13px] text-emerald-800"><CheckCircle2 className="size-4" /> Toutes les commandes sont prêtes.</p>
        ) : KITCHEN.map(status => {
          const list = orders.filter(order => order.status === status);
          const look = orderStatus(status);
          return (
            <div key={status}>
              <div className="mb-1.5 flex items-center justify-between text-[13px]">
                <span className="flex items-center gap-2"><look.icon className="size-4" style={{ color: look.color }} />{look.label}</span>
                <span className="font-semibold tabular-nums">{list.length}</span>
              </div>
              <Meter value={list.length} max={most} color={look.color} />
            </div>
          );
        })}
        <div className="border-t pt-4">
          <div className="flex items-center gap-3">
            <IconTile icon={ChefHat} className="bg-secondary text-slate-600" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium">Délai supplémentaire</p>
              <p className="text-xs text-muted-foreground">Annoncé aux clients en cas d'affluence</p>
            </div>
            <div className="flex items-center rounded-lg border">
              <Button variant="ghost" size="icon-sm" aria-label="Réduire de 5 minutes" disabled={minutes <= 0 || update.isPending} onClick={() => update.mutate({ prepDelayMinutes: Math.max(0, minutes - 5) })}><Minus /></Button>
              <span className="w-14 text-center text-[13px] font-semibold tabular-nums">{minutes} min</span>
              <Button variant="ghost" size="icon-sm" aria-label="Ajouter 5 minutes" disabled={minutes >= 120 || update.isPending} onClick={() => update.mutate({ prepDelayMinutes: Math.min(120, minutes + 5) })}><Plus /></Button>
            </div>
          </div>
        </div>
      </div>
    </PanelCard>
  );
}
