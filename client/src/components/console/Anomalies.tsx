import { useState } from "react";
import { CircleCheck, Undo2, Moon } from "lucide-react";
import { EmptyState, IconTile, PageHeader, PageLoader, PanelCard, Segmented } from "@/components/panel";
import { trpc, type RouterOutputs } from "@/lib/trpc";

const THRESHOLDS = [
  { value: "3", label: "3 jours" },
  { value: "7", label: "7 jours" },
  { value: "14", label: "14 jours" },
  { value: "30", label: "30 jours" },
] as const;

export function AnomalyList({ anomalies }: { anomalies: RouterOutputs["support"]["getAnomalies"] }) {
  return (
    <ul className="divide-y border-t">
      {anomalies.map((anomaly, index) => (
        <li key={index} className="flex items-center gap-3 px-5 py-3">
          <IconTile icon={anomaly.severity === "error" ? Undo2 : Moon} className={anomaly.severity === "error" ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-700"} />
          <div className="min-w-0">
            <p className="text-sm font-medium">{anomaly.snackName}</p>
            <p className="text-[13px] text-muted-foreground">{anomaly.message}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Anomalies() {
  const [threshold, setThreshold] = useState<(typeof THRESHOLDS)[number]["value"]>("7");
  const { data: anomalies } = trpc.support.getAnomalies.useQuery({ inactiveDaysThreshold: Number(threshold) });

  return (
    <>
      <PageHeader title="Anomalies" description="Restaurants sans commande et remboursements à faire à la main">
        <Segmented label="Sans commande depuis" value={threshold} onChange={setThreshold} options={THRESHOLDS} />
      </PageHeader>
      {!anomalies ? <PageLoader /> : (
        <PanelCard bodyClassName="p-0">
          {anomalies.length === 0
            ? <EmptyState icon={CircleCheck} title="Aucune anomalie">Tous les restaurants actifs reçoivent des commandes et aucun remboursement n'est en attente.</EmptyState>
            : <AnomalyList anomalies={anomalies} />}
        </PanelCard>
      )}
    </>
  );
}
