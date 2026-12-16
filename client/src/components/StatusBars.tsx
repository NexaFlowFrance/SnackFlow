import { Meter } from "@/components/panel";
import { ORDER_STATUS } from "@/lib/orderStatus";

/** Nombre de commandes par statut. */
export function StatusBars({ statuses }: { statuses: { status: string; count: number }[] }) {
  const counts = new Map(statuses.map(s => [s.status, s.count]));
  const total = Object.keys(ORDER_STATUS).reduce((sum, key) => sum + (counts.get(key) ?? 0), 0);
  return (
    <ul className="space-y-2.5">
      {Object.entries(ORDER_STATUS).map(([key, look]) => (
        <li key={key} className="grid grid-cols-[1fr_5rem_2.5rem] items-center gap-3 text-[13px]">
          <span className="flex items-center gap-2 truncate">
            <look.icon className="size-4 shrink-0" style={{ color: look.color }} />
            {look.label}
          </span>
          <Meter value={counts.get(key) ?? 0} max={total} color={look.color} />
          <span className="text-right font-semibold tabular-nums">{counts.get(key) ?? 0}</span>
        </li>
      ))}
    </ul>
  );
}
