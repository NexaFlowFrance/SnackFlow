import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { euro, plural } from "@/lib/format";

export type ActivityPoint = { key: string; revenue: number; orders: number };
type Bucket = "hour" | "day" | "month";

const REVENUE = "#059669";
const ORDERS = "#2563eb";
const axis = { tick: { fontSize: 11, fill: "#64748b" }, tickLine: false, axisLine: false } as const;

function keyToDate(key: string) {
  const [year, month, day = 1] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function label(key: string, bucket: Bucket, long = false) {
  if (bucket === "hour") return `${Number(key)} h`;
  if (bucket === "month") return keyToDate(key).toLocaleDateString("fr-FR", { month: long ? "long" : "short", year: long ? "numeric" : "2-digit" });
  return keyToDate(key).toLocaleDateString("fr-FR", long ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "short" });
}

const shortEuro = (cents: number) =>
  cents >= 100_000 ? `${(cents / 100_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} k€` : `${Math.round(cents / 100)} €`;

function PointTooltip({ active, payload, bucket }: { active?: boolean; payload?: { payload: ActivityPoint }[]; bucket: Bucket }) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium first-letter:uppercase">{label(point.key, bucket, true)}</p>
      <p className="mt-1 flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: REVENUE }} />{euro(point.revenue)}</p>
      <p className="mt-0.5 flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: ORDERS }} />{plural(point.orders, "commande")}</p>
    </div>
  );
}

function ChartTitle({ color, children }: { color: string; children: string }) {
  return (
    <p className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
      <span className="size-2.5 rounded-[3px]" style={{ background: color }} />
      {children}
    </p>
  );
}

/** Chiffre d'affaires et nombre de commandes : deux graphiques alignés plutôt qu'un double axe. */
export function ActivityCharts({ data, bucket }: { data: ActivityPoint[]; bucket: Bucket }) {
  const margin = { top: 4, right: 4, bottom: 0, left: 0 };
  const xAxis = (hide: boolean) => (
    <XAxis dataKey="key" tickFormatter={key => label(key, bucket)} minTickGap={16} interval="preserveStartEnd" height={hide ? 1 : 24} hide={hide} scale="band" {...axis} />
  );
  const summary = `${plural(data.reduce((total, p) => total + p.orders, 0), "commande")}, ${euro(data.reduce((total, p) => total + p.revenue, 0))}`;
  return (
    <div className="space-y-5" role="img" aria-label={`Évolution du chiffre d'affaires et des commandes : ${summary}`}>
      <div>
        <ChartTitle color={REVENUE}>Chiffre d'affaires</ChartTitle>
        <ResponsiveContainer width="100%" height={180}>
          <AreaChart data={data} margin={margin} syncId="activity">
            <defs>
              <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={REVENUE} stopOpacity={0.2} />
                <stop offset="100%" stopColor={REVENUE} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#eef0f4" vertical={false} />
            {xAxis(true)}
            <YAxis width={52} tickCount={4} tickFormatter={shortEuro} {...axis} />
            <Tooltip content={<PointTooltip bucket={bucket} />} cursor={{ stroke: "#94a3b8" }} />
            <Area type="monotone" dataKey="revenue" stroke={REVENUE} strokeWidth={2} fill="url(#revenue-fill)" isAnimationActive={false} dot={data.length === 1} activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div>
        <ChartTitle color={ORDERS}>Commandes</ChartTitle>
        <ResponsiveContainer width="100%" height={130}>
          <BarChart data={data} margin={margin} syncId="activity" barCategoryGap="25%">
            <CartesianGrid stroke="#eef0f4" vertical={false} />
            {xAxis(false)}
            <YAxis width={52} tickCount={4} allowDecimals={false} {...axis} />
            <Tooltip content={<PointTooltip bucket={bucket} />} cursor={{ fill: "#f1f3f6" }} />
            <Bar dataKey="orders" fill={ORDERS} radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
