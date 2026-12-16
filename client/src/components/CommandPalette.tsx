import { useEffect, useMemo, useState } from "react";
import { Receipt, Search, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { useLocation } from "wouter";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { euro } from "@/lib/format";
import { cn } from "@/lib/utils";
import { orderStatus } from "@/lib/orderStatus";
import { ACCOUNT_ITEM, SETTINGS, type NavSection } from "./navigation";

type Entry = { key: string; group: string; label: string; detail?: string; icon: LucideIcon; path: string };

const normalize = (text: string) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Recherche rapide (Ctrl K) : pages, commandes et produits. */
export function CommandPalette({ open, onOpenChange, sections, searchRestaurant }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: NavSection[];
  searchRestaurant: boolean;
}) {
  const [, navigate] = useLocation();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const enabled = open && searchRestaurant;
  const { data: orders } = trpc.orders.list.useQuery(undefined, { enabled });
  const { data: products } = trpc.products.listAll.useQuery(undefined, { enabled });

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);
  useEffect(() => setSelected(0), [query]);

  const entries = useMemo<Entry[]>(() => {
    const q = normalize(query.trim());
    const matches = (...texts: (string | null | undefined)[]) => texts.some(text => text && normalize(text).includes(q));
    const pages = [...sections.flatMap(section => section.items), ACCOUNT_ITEM]
      .filter(item => matches(item.label))
      .map(item => ({ key: item.path, group: "Pages", label: item.label, icon: item.icon, path: item.path }));
    if (!q) return pages;

    const digits = q.replace(/\s/g, "");
    const foundOrders = (orders ?? [])
      .filter(o => matches(o.orderNumber, o.customerName) || (digits.length >= 4 && o.customerPhone?.replace(/\s/g, "").includes(digits)))
      .slice(0, 6)
      .map(o => ({
        key: `order-${o.id}`, group: "Commandes", label: `${o.orderNumber} · ${o.customerName}`,
        detail: `${orderStatus(o.status).label} · ${euro(o.totalAmount)}`, icon: Receipt, path: `/order-detail/${o.id}`,
      }));
    const foundProducts = (products ?? [])
      .filter(p => matches(p.name))
      .slice(0, 6)
      .map(p => ({ key: `product-${p.id}`, group: "Produits", label: p.name, detail: euro(p.price), icon: UtensilsCrossed, path: "/manage" }));
    const settings = !searchRestaurant ? [] : Object.entries(SETTINGS)
      .filter(([, tab]) => matches(tab.label, tab.description))
      .map(([key, tab]) => ({ key: `settings-${key}`, group: "Réglages", label: tab.label, detail: tab.description, icon: tab.icon, path: `/settings#${key}` }))
      .filter(entry => !pages.some(page => page.path === entry.path));
    return [...foundOrders, ...foundProducts, ...pages, ...settings];
  }, [query, orders, products, sections, searchRestaurant]);

  const go = (entry: Entry | undefined) => {
    if (!entry) return;
    onOpenChange(false);
    navigate(entry.path);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[12vh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl" showCloseButton={false}>
        <DialogTitle className="sr-only">Rechercher</DialogTitle>
        <DialogDescription className="sr-only">Pages, commandes, clients et produits</DialogDescription>
        <div className="flex items-center gap-3 border-b px-4">
          <Search className="size-4 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSelected(i => Math.min(i + 1, entries.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSelected(i => Math.max(i - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); go(entries[selected]); }
            }}
            placeholder={searchRestaurant ? "N° de commande, client, téléphone, produit…" : "Aller à…"}
            aria-label="Rechercher"
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-2">
          {entries.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Aucun résultat pour « {query} »</p>}
          {entries.map((entry, index) => (
            <div key={entry.key}>
              {entry.group !== entries[index - 1]?.group && (
                <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{entry.group}</p>
              )}
              <button
                type="button"
                onMouseMove={() => setSelected(index)}
                onClick={() => go(entry)}
                className={cn("flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm", index === selected && "bg-accent")}
              >
                <entry.icon className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                {entry.detail && <span className="min-w-0 truncate text-xs text-muted-foreground">{entry.detail}</span>}
              </button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
