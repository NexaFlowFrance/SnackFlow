import { useEffect, useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, History as HistoryIcon, PackageX, Receipt, Search } from "lucide-react";
import { Link, useLocation } from "wouter";
import { OrderCard } from "@/components/orders/OrderCard";
import { PickupTimeDialog, RefuseDialog, StockDialog } from "@/components/orders/OrderDialogs";
import { useOrderActions, type OrderWithItems } from "@/components/orders/useOrderActions";
import { EmptyState, Page, PageHeader, PageLoader, PanelCard, PaymentPill, Segmented, StatusPill, tableBody, tableHead } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHashTab } from "@/hooks/useHash";
import { useNow } from "@/hooks/useNow";
import { euro, plural, shortDateTime } from "@/lib/format";
import { CHANNELS, channelOf, ORDER_STATUS } from "@/lib/orderStatus";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

export default function Orders() {
  const [tab] = useHashTab(["service", "historique"], "service");
  return <Page>{tab === "historique" ? <History /> : <Wall />}</Page>;
}

const COLUMNS = ["pending", "validated", "preparing", "ready"] as const;
type Column = (typeof COLUMNS)[number];
const EMPTY: Record<Column, string> = {
  pending: "Aucune commande à valider",
  validated: "Aucune commande validée",
  preparing: "Rien en préparation",
  ready: "Aucune commande prête aujourd'hui",
};

/** Mur des commandes : une colonne par étape, de la réception à la remise au client. */
function Wall() {
  const now = useNow();
  const actions = useOrderActions();
  const { data: orders } = trpc.orders.list.useQuery(undefined, { refetchInterval: 10_000 });
  const [column, setColumn] = useState<Column>("pending");
  const [dialog, setDialog] = useState<{ type: "refuse" | "postpone"; order: OrderWithItems } | null>(null);
  const [stockOpen, setStockOpen] = useState(false);

  if (!orders) return <PageLoader />;

  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const pickup = (order: OrderWithItems) => new Date(order.pickupTime).getTime();
  const inColumn = (status: Column) =>
    status === "ready"
      ? orders.filter(o => o.status === "ready" && new Date(o.updatedAt).getTime() >= midnight).sort((a, b) => pickup(b) - pickup(a))
      : orders.filter(o => o.status === status).sort((a, b) => pickup(a) - pickup(b));
  const lists: Record<Column, OrderWithItems[]> = {
    pending: inColumn("pending"),
    validated: inColumn("validated"),
    preparing: inColumn("preparing"),
    ready: inColumn("ready"),
  };
  const active = lists.pending.length + lists.validated.length + lists.preparing.length;

  return (
    <>
      <PageHeader title="Commandes" description={active > 0 ? `${plural(active, "commande")} en cours` : "Les nouvelles commandes s'affichent ici automatiquement, avec une alerte sonore."}>
        <Button variant="outline" onClick={() => setStockOpen(true)}><PackageX /> Ruptures de stock</Button>
        <Button variant="outline" asChild><Link href="/orders#historique"><HistoryIcon /> Historique</Link></Button>
      </PageHeader>

      {/* Sur téléphone, une étape à la fois */}
      <div className="grid grid-cols-4 gap-1 rounded-lg border bg-card p-1 lg:hidden" role="tablist" aria-label="Étape">
        {COLUMNS.map(status => {
          const look = ORDER_STATUS[status];
          return (
            <button
              key={status}
              role="tab"
              aria-selected={status === column}
              onClick={() => setColumn(status)}
              className={cn("flex min-w-0 flex-col items-center gap-0.5 rounded-md px-1 py-1.5 text-[11px] font-medium text-muted-foreground", status === column && "bg-accent text-foreground")}
            >
              <span className="flex items-center gap-1 text-sm font-semibold tabular-nums"><look.icon className="size-3.5" style={{ color: look.color }} />{lists[status].length}</span>
              <span className="w-full truncate text-center">{look.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-4 xl:gap-3">
        {COLUMNS.map(status => {
          const look = ORDER_STATUS[status];
          return (
            <section key={status} aria-label={look.label} className={cn("min-w-0 rounded-xl lg:block lg:border lg:bg-slate-100/70 lg:p-2", status !== column && "hidden")}>
              <h2 className="mb-3 hidden items-center gap-2 px-1 text-[13px] font-semibold lg:flex">
                <look.icon className="size-4" style={{ color: look.color }} />
                {look.label}
                <span className="ml-auto rounded-md bg-card px-2 py-0.5 text-xs tabular-nums ring-1 ring-border">{lists[status].length}</span>
              </h2>
              <div className="space-y-3">
                {lists[status].map(order => (
                  <OrderCard key={order.id} order={order} actions={actions} now={now} onRefuse={() => setDialog({ type: "refuse", order })} onPostpone={() => setDialog({ type: "postpone", order })} />
                ))}
                {lists[status].length === 0 && (
                  <p className="rounded-lg border border-dashed bg-card/60 px-4 py-8 text-center text-[13px] text-muted-foreground">{EMPTY[status]}</p>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {dialog?.type === "refuse" && <RefuseDialog order={dialog.order} actions={actions} onClose={() => setDialog(null)} />}
      {dialog?.type === "postpone" && <PickupTimeDialog order={dialog.order} actions={actions} onClose={() => setDialog(null)} />}
      {stockOpen && <StockDialog onClose={() => setStockOpen(false)} />}
    </>
  );
}

type Filter = "all" | "ready" | "refused";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Toutes" },
  { value: "ready", label: "Prêtes" },
  { value: "refused", label: "Refusées" },
];

function History() {
  const [, navigate] = useLocation();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Filter>("all");
  const [page, setPage] = useState(1);

  // On attend la fin de la frappe avant d'interroger le serveur
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const { data } = trpc.orders.history.useQuery(
    { search: query || undefined, status: status === "all" ? undefined : status, page },
    { placeholderData: keepPreviousData },
  );
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <PageHeader title="Historique des commandes" description={data ? plural(data.total, "commande") : "Chargement…"}>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Numéro, nom ou téléphone" aria-label="Rechercher une commande" className="bg-card pl-9" />
        </div>
        <Segmented label="Statut" value={status} onChange={value => { setStatus(value); setPage(1); }} options={FILTERS} />
      </PageHeader>

      {!data ? <PageLoader /> : (
        <PanelCard bodyClassName="p-0">
          {data.orders.length === 0 ? (
            <EmptyState icon={Receipt} title="Aucune commande trouvée" />
          ) : (
            <div className="overflow-x-auto rounded-xl">
              <table className="w-full whitespace-nowrap">
                <thead className={tableHead}>
                  <tr className="border-b">
                    <th>N° commande</th><th>Client</th><th>Canal</th><th>Statut</th><th>Paiement</th><th className="text-right">Montant</th><th className="text-right">Date</th>
                  </tr>
                </thead>
                <tbody className={tableBody}>
                  {data.orders.map(order => (
                    <tr key={order.id} onClick={() => navigate(`/order-detail/${order.id}`)} className="cursor-pointer hover:bg-slate-50">
                      <td className="font-medium"><Link href={`/order-detail/${order.id}`} onClick={e => e.stopPropagation()}>{order.orderNumber}</Link></td>
                      <td>{order.customerName}{order.customerPhone && <span className="block text-xs text-muted-foreground">{order.customerPhone}</span>}</td>
                      <td className="text-muted-foreground">{CHANNELS.find(c => c.key === channelOf(order))?.label}</td>
                      <td><StatusPill status={order.status} /></td>
                      <td><PaymentPill order={order} /></td>
                      <td className="text-right font-medium tabular-nums">{euro(order.totalAmount)}</td>
                      <td className="text-right tabular-nums text-muted-foreground">{shortDateTime(order.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pages > 1 && (
            <div className="flex items-center justify-between border-t px-5 py-3 text-[13px] text-muted-foreground">
              <span>Page {page} sur {pages}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft /> Précédente</Button>
                <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Suivante <ChevronRight /></Button>
              </div>
            </div>
          )}
        </PanelCard>
      )}
    </>
  );
}
