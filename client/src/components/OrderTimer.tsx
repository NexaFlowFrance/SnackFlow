import { useNow } from "@/hooks/useNow";
import { cn } from "@/lib/utils";

/** Temps restant avant le refus automatique d'une commande non validée. */
export function OrderTimer({ since, maxMinutes }: { since: Date | string; maxMinutes: number }) {
  const now = useNow(1000);
  const total = maxMinutes * 60_000;
  const remaining = Math.max(0, new Date(since).getTime() + total - now);
  const share = Math.min(1, remaining / total);
  const minutes = Math.floor(remaining / 60_000);
  const seconds = String(Math.floor((remaining % 60_000) / 1000)).padStart(2, "0");

  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{remaining > 0 ? "Refus automatique dans" : "Refus automatique en cours"}</span>
        {remaining > 0 && <span className={cn("font-semibold tabular-nums", share < 0.3 && "text-red-600")}>{minutes}:{seconds}</span>}
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-secondary">
        <div className={cn("h-full rounded-full", share < 0.3 ? "bg-red-500" : share < 0.6 ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  );
}
