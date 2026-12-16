import { useState } from "react";
import { Download, ShoppingBag } from "lucide-react";
import { EmptyState, PageHeader, PageLoader, PanelCard, Segmented, StatusPill, tableBody, tableHead } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { csvAmount, downloadCsv } from "@/lib/csv";
import { euro, plural, shortDateTime } from "@/lib/format";
import { ORDER_STATUS, orderStatus } from "@/lib/orderStatus";
import { trpc } from "@/lib/trpc";
import { contains, SearchBox } from "./SearchBox";

const FILTERS = [{ value: "all", label: "Toutes" }, ...Object.entries(ORDER_STATUS).map(([value, look]) => ({ value, label: look.label }))];

/** Dernières commandes de tous les restaurants. */
export function AllOrders() {
  const { data: orders } = trpc.support.getAllOrders.useQuery();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  if (!orders) return <PageLoader />;
  const shown = orders.filter(o => (status === "all" || o.status === status) && contains(search, o.orderNumber, o.customerName, o.snackName));

  return (
    <>
      <PageHeader title="Commandes" description={`${plural(orders.length, "dernière commande", "dernières commandes")}, tous établissements confondus`}>
        <SearchBox value={search} onChange={setSearch} label="Numéro, client ou restaurant" />
        <Button
          variant="outline"
          onClick={() => downloadCsv("commandes", ["N° commande", "Restaurant", "Client", "Statut", "Total TTC", "Date"], shown.map(o => [o.orderNumber, o.snackName, o.customerName, orderStatus(o.status).label, csvAmount(o.totalAmount), new Date(o.createdAt).toLocaleString("fr-FR")]))}
        >
          <Download /> Exporter
        </Button>
      </PageHeader>
      <Segmented label="Statut" value={status} onChange={setStatus} options={FILTERS} />
      <PanelCard bodyClassName="p-0">
        {shown.length === 0 ? <EmptyState icon={ShoppingBag} title="Aucune commande trouvée" /> : (
          <div className="overflow-x-auto rounded-xl">
            <table className="w-full whitespace-nowrap">
              <thead className={tableHead}><tr className="border-b"><th>N° commande</th><th>Restaurant</th><th>Client</th><th>Statut</th><th className="text-right">Montant</th><th className="text-right">Date</th></tr></thead>
              <tbody className={tableBody}>
                {shown.map(order => (
                  <tr key={order.id}>
                    <td className="font-medium">{order.orderNumber}</td>
                    <td>{order.snackName}</td>
                    <td className="text-muted-foreground">{order.customerName}</td>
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
    </>
  );
}
