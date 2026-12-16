import type { ComponentProps, ReactNode } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Loader2, type LucideIcon } from "lucide-react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import { orderStatus, paymentLook } from "@/lib/orderStatus";

/** Briques de l'espace restaurateur : mêmes marges, mêmes titres, mêmes cartes partout. */

export function Page({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("mx-auto w-full max-w-[1680px] space-y-4 p-4 sm:p-6 lg:px-8", className)} {...props} />;
}

export function PageHeader({ title, description, children }: { title: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 pb-1 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function PanelCard({ title, description, action, className, bodyClassName, children }: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("min-w-0 rounded-xl border bg-card", className)}>
      {(title || action) && (
        <header className={cn("flex justify-between gap-3 px-5 pt-4", description ? "items-start" : "items-center")}>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{title}</h2>
            {description && <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cn("p-5", title && "pt-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-primary hover:underline">
      {children}
      <ArrowRight className="size-3.5" />
    </Link>
  );
}

export function IconTile({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", className)}>
      <Icon className="size-[18px]" />
    </span>
  );
}

/** Choix exclusif compact (période, filtre). */
export function Segmented<T extends string>({ value, onChange, options, label }: {
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-lg border bg-secondary p-0.5 scrollbar-hide">
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "h-8 whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition-colors",
            option.value === value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Évolution en pourcentage, ou null si la comparaison n'a pas de sens. */
export function trend(current: number, previous: number | undefined): number | null {
  if (!previous) return null;
  return ((current - previous) / previous) * 100;
}

export function Kpi({ label, value, delta, hint, accent }: { label: string; value: ReactNode; delta?: number | null; hint?: ReactNode; accent: string }) {
  const rounded = delta == null ? null : Math.round(delta * 10) / 10;
  return (
    <div className="relative min-w-0 rounded-xl border bg-card p-4 sm:px-5">
      <span className="absolute -top-px left-5 h-[3px] w-6 rounded-b-full" style={{ background: accent }} />
      <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
        <p className="text-xl font-semibold tracking-tight tabular-nums sm:text-[26px] sm:leading-8">{value}</p>
        {rounded !== null && rounded !== 0 && (
          <span className={cn("inline-flex items-center text-xs font-semibold tabular-nums", rounded > 0 ? "text-emerald-700" : "text-red-600")}>
            {rounded > 0 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
            {Math.abs(rounded).toLocaleString("fr-FR")} %
          </span>
        )}
      </div>
      <p className="mt-1.5 min-h-4 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

const pill = "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset";

export function Pill({ icon: Icon, className, children }: { icon?: LucideIcon; className?: string; children: ReactNode }) {
  return (
    <span className={cn(pill, "bg-slate-100 text-slate-700 ring-slate-200", className)}>
      {Icon && <Icon className="size-3" />}
      {children}
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const look = orderStatus(status);
  return <Pill icon={look.icon} className={look.badge}>{look.label}</Pill>;
}

export function PaymentPill({ order }: { order: { paymentStatus: string; orderType: string } }) {
  const look = paymentLook(order);
  return <Pill icon={look.icon} className={look.badge}>{look.label}</Pill>;
}

export function Meter({ value, max, color = "var(--brand)" }: { value: number; max: number; color?: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
      <div className="h-full rounded-full" style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%`, background: color }} />
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <Icon className="size-5" />
      </span>
      <p className="mt-3 text-sm font-medium">{title}</p>
      {children && <div className="mt-1 max-w-sm text-[13px] text-muted-foreground">{children}</div>}
    </div>
  );
}

export function PageLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Chargement">
      <Loader2 className="size-6 animate-spin text-muted-foreground" />
    </div>
  );
}

export const tableHead = "bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground [&_th]:px-5 [&_th]:py-2.5";
export const tableBody = "divide-y text-[13px] [&_td]:px-5 [&_td]:py-3";
