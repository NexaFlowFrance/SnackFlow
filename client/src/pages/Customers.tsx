import { useState } from "react";
import { Mail, Users } from "lucide-react";
import { keepPreviousData } from "@tanstack/react-query";
import { Link } from "wouter";
import { EmptyState, Kpi, Page, PageHeader, PageLoader, PanelCard, Segmented, tableBody, tableHead } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { euro } from "@/lib/format";
import { trpc } from "@/lib/trpc";

const RANGES = [
  { value: "30", label: "30 jours" },
  { value: "90", label: "3 mois" },
  { value: "365", label: "1 an" },
] as const;

export default function Customers() {
  const [range, setRange] = useState<(typeof RANGES)[number]["value"]>("90");
  const { data } = trpc.statistics.customers.useQuery({ days: Number(range) }, { placeholderData: keepPreviousData });
  const { data: loyalty } = trpc.loyalty.getProgram.useQuery();
  const rate = data && data.totalCustomers > 0 ? Math.round((data.repeatCustomers / data.totalCustomers) * 100) : null;

  return (
    <Page>
      <PageHeader title="Clientèle" description="Vos clients, reconnus par l'adresse email donnée à la commande.">
        <Segmented label="Période" value={range} onChange={setRange} options={RANGES} />
        <Button variant="outline" asChild><Link href="/settings#emails"><Mail /> Écrire à mes clients</Link></Button>
      </PageHeader>

      {!data ? <PageLoader /> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Kpi label="Clients" accent="#2563eb" value={data.totalCustomers.toLocaleString("fr-FR")} hint="ont commandé sur la période" />
            <Kpi label="Clients fidèles" accent="#059669" value={data.repeatCustomers.toLocaleString("fr-FR")} hint="au moins deux commandes" />
            <Kpi label="Taux de retour" accent="#e8590c" value={rate === null ? "—" : `${rate} %`} hint="des clients sont revenus" />
            <Kpi
              label="Programme de fidélité"
              accent="var(--brand)"
              value={loyalty?.enabled ? "Actif" : "Inactif"}
              hint={<Link href="/settings#fidelite" className="font-medium text-primary hover:underline">{loyalty?.enabled ? "Gérer les récompenses" : "L'activer pour faire revenir vos clients"}</Link>}
            />
          </div>

          <PanelCard title="Meilleurs clients" description="Classés par montant dépensé" bodyClassName="p-0 pt-4">
            {data.topCustomers.length === 0 ? (
              <EmptyState icon={Users} title="Pas encore de client sur cette période" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap">
                  <thead className={tableHead}>
                    <tr className="border-y"><th>Client</th><th className="text-right">Commandes</th><th className="text-right">Panier moyen</th><th className="text-right">Total dépensé</th><th className="text-right">Dernière commande</th></tr>
                  </thead>
                  <tbody className={tableBody}>
                    {data.topCustomers.map(customer => (
                      <tr key={`${customer.email}-${customer.name}`}>
                        <td>
                          <p className="font-medium">{customer.name}</p>
                          <a href={`mailto:${customer.email}`} className="text-xs text-muted-foreground hover:underline">{customer.email}</a>
                        </td>
                        <td className="text-right tabular-nums">{customer.orderCount}</td>
                        <td className="text-right tabular-nums">{euro(Math.round(customer.totalSpent / customer.orderCount))}</td>
                        <td className="text-right font-medium tabular-nums">{euro(customer.totalSpent)}</td>
                        <td className="text-right tabular-nums text-muted-foreground">{new Date(customer.lastOrder).toLocaleDateString("fr-FR")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PanelCard>
        </>
      )}
    </Page>
  );
}
