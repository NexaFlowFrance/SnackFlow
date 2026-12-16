import { useEffect, useState, type ReactNode } from "react";
import { Bell, ChevronRight, ChevronsUpDown, ExternalLink, Loader2, LogOut, Menu, PanelLeft, Plus, Search, TriangleAlert, UserRound } from "lucide-react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarInset,
  SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarProvider, useSidebar,
} from "@/components/ui/sidebar";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useHash } from "@/hooks/useHash";
import { useNewOrderDetection } from "@/hooks/useNewOrderDetection";
import { notifyNewOrder } from "@/lib/notification";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./CommandPalette";
import CreateOrderDialog from "./CreateOrderDialog";
import { DashboardLayoutSkeleton } from "./DashboardLayoutSkeleton";
import NewOrderAlert from "./NewOrderAlert";
import { ACCOUNT_ITEM, ADMIN_NAV, findActive, RESTAURANT_NAV } from "./navigation";
import { EmptyState } from "./panel";

/** Cadre de l'espace restaurateur et de la console : menu, barre du haut, alertes de commande. */
export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { loading, user, isMasterAdmin, isStandalone } = useAuth({ redirectOnUnauthenticated: true, redirectPath: "/login" });
  const [createOrderOpen, setCreateOrderOpen] = useState(false);

  if (loading) return <DashboardLayoutSkeleton />;
  if (!user) return null;

  const hasRestaurant = !isMasterAdmin && (isStandalone || !!user.snackId);

  return (
    <SidebarProvider defaultOpen={!document.cookie.includes("sidebar_state=false")} style={{ "--sidebar-width": "15rem", "--sidebar-width-icon": "3.5rem" } as React.CSSProperties}>
      <Shell hasRestaurant={hasRestaurant} onCreateOrder={() => setCreateOrderOpen(true)}>
        {hasRestaurant || isMasterAdmin ? children : (
          <EmptyState icon={TriangleAlert} title="Aucun restaurant associé à ce compte">
            Demandez à l'administrateur de rattacher votre compte à votre restaurant.
          </EmptyState>
        )}
      </Shell>
      {createOrderOpen && <CreateOrderDialog onClose={() => setCreateOrderOpen(false)} />}
    </SidebarProvider>
  );
}

function Shell({ hasRestaurant, onCreateOrder, children }: { hasRestaurant: boolean; onCreateOrder: () => void; children: ReactNode }) {
  const { user, logout, isMasterAdmin } = useAuth();
  const [location, navigate] = useLocation();
  const hash = useHash();
  const { toggleSidebar, isMobile, setOpenMobile } = useSidebar();
  const [searchOpen, setSearchOpen] = useState(false);

  const sections = isMasterAdmin ? ADMIN_NAV : RESTAURANT_NAV;
  const active = findActive(sections, location, hash);

  // Nouvelles commandes : vérifiées en continu, quelle que soit la page ouverte
  const { data: orders } = trpc.orders.list.useQuery(undefined, { refetchInterval: 10_000, enabled: hasRestaurant });
  const { newOrder, clearNewOrder } = useNewOrderDetection(orders, hasRestaurant);
  const pending = orders?.filter(order => order.status === "pending").length ?? 0;
  useEffect(() => {
    if (newOrder) notifyNewOrder();
  }, [newOrder]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setSearchOpen(open => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const go = (path: string) => {
    navigate(path);
    if (isMobile) setOpenMobile(false);
  };

  const crumbs = location.startsWith("/order-detail/")
    ? ["Service", "Commandes", "Détail"]
    : location === ACCOUNT_ITEM.path
      ? [ACCOUNT_ITEM.label]
      : [active?.section, active?.item.label].filter((text): text is string => !!text);

  return (
    <>
      <Sidebar collapsible="icon" className="border-sidebar-border">
        <SidebarHeader className="gap-3 px-3 pb-2 pt-4">
          <Link href={isMasterAdmin ? "/support-dashboard" : "/dashboard"} className="flex h-10 items-center px-1.5 group-data-[collapsible=icon]:hidden">
            <img src="/logo.png" alt="SnackFlow" className="h-10 w-auto" />
          </Link>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Rechercher"
            className="flex h-9 w-full items-center gap-2 rounded-lg border bg-card px-2.5 text-[13px] text-muted-foreground transition-colors hover:border-slate-300 group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
          >
            <Search className="size-4 shrink-0" />
            <span className="flex-1 text-left group-data-[collapsible=icon]:hidden">Rechercher…</span>
            <kbd className="rounded border bg-secondary px-1.5 font-sans text-[10px] font-medium group-data-[collapsible=icon]:hidden">Ctrl K</kbd>
          </button>
        </SidebarHeader>

        <SidebarContent className="gap-0 px-1 pb-2">
          {sections.map((section, index) => (
            <SidebarGroup key={section.title ?? index} className="py-1">
              {section.title && (
                <SidebarGroupLabel className="h-7 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{section.title}</SidebarGroupLabel>
              )}
              <SidebarMenu className="gap-0.5">
                {section.items.map(item => {
                  const isActive = item === active?.item;
                  return (
                    <SidebarMenuItem key={item.path}>
                      <SidebarMenuButton
                        isActive={isActive}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => go(item.path)}
                        tooltip={item.label}
                        className="h-8.5 gap-2.5 text-[13px] font-medium data-[active=true]:bg-card data-[active=true]:shadow-xs data-[active=true]:ring-1 data-[active=true]:ring-border"
                      >
                        <item.icon className={isActive ? "text-brand" : "text-slate-500"} />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                      {item.path === "/orders" && pending > 0 && (
                        <SidebarMenuBadge className="bg-primary text-[11px] text-white peer-hover/menu-button:text-white peer-data-[active=true]/menu-button:text-white">{pending}</SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </SidebarContent>

        <SidebarFooter className="p-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex w-full items-center gap-2.5 rounded-lg border bg-card p-2 text-left outline-none transition-colors hover:border-slate-300 focus-visible:ring-2 focus-visible:ring-ring group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-xs font-semibold text-primary">
                  {(user?.name || user?.email || "?").slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
                  <span className="block truncate text-[13px] font-medium text-foreground">{user?.name || "Mon compte"}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{user?.email}</span>
                </span>
                <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-52">
              <DropdownMenuItem onClick={() => go(ACCOUNT_ITEM.path)}>
                <UserRound /> Mon compte
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={logout} variant="destructive">
                <LogOut /> Se déconnecter
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset className="min-w-0 bg-panel">
        <ImpersonationBanner />
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card px-3 sm:px-4 lg:px-6">
          <Button variant="ghost" size="icon-sm" onClick={toggleSidebar} aria-label="Afficher ou réduire le menu">
            {isMobile ? <Menu /> : <PanelLeft className="text-muted-foreground" />}
          </Button>
          <nav aria-label="Fil d'Ariane" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px]">
            {crumbs.map((crumb, index) => {
              const last = index === crumbs.length - 1;
              return (
                <span key={crumb} className={cn("items-center gap-1.5", last ? "flex min-w-0" : "hidden sm:flex")}>
                  {index > 0 && <ChevronRight className="hidden size-3.5 text-slate-300 sm:block" />}
                  <span className={cn("truncate", last ? "font-medium" : "text-muted-foreground")}>{crumb}</span>
                </span>
              );
            })}
          </nav>
          {hasRestaurant && <RestaurantActions pending={pending} onCreateOrder={onCreateOrder} />}
        </header>
        <div className="flex-1">{children}</div>
      </SidebarInset>

      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} sections={sections} searchRestaurant={hasRestaurant} />

      {newOrder && (
        <NewOrderAlert orderNumber={newOrder.orderNumber} customerName={newOrder.customerName} onDismiss={clearNewOrder} />
      )}
    </>
  );
}

/** À droite de la barre du haut : prise de commandes, page publique, commandes à valider. */
function RestaurantActions({ pending, onCreateOrder }: { pending: number; onCreateOrder: () => void }) {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const { data: snack } = trpc.snacks.current.useQuery();
  const { data: share } = trpc.snacks.shareInfo.useQuery();
  const setActive = trpc.snacks.update.useMutation({
    onSuccess: (_, input) => {
      utils.snacks.current.invalidate();
      toast.success(input.isActive ? "Les commandes en ligne sont ouvertes" : "Les commandes en ligne sont suspendues");
    },
    onError: error => toast.error(error.message),
  });

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {snack && (
        <label className="hidden h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-[13px] font-medium md:flex">
          <span className={cn("size-2 rounded-full", snack.isActive ? "bg-emerald-500" : "bg-red-500")} />
          {snack.isActive ? "Commandes ouvertes" : "Commandes suspendues"}
          <Switch checked={snack.isActive} disabled={setActive.isPending} onCheckedChange={isActive => setActive.mutate({ isActive })} aria-label="Prendre des commandes en ligne" />
        </label>
      )}
      {share && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="icon" className="hidden sm:inline-flex" asChild>
              <a href={share.url} target="_blank" rel="noopener noreferrer" aria-label="Voir ma page de commande">
                <ExternalLink />
              </a>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Voir ma page de commande</TooltipContent>
        </Tooltip>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="outline" size="icon" className="relative" onClick={() => navigate("/orders")} aria-label={`Commandes à valider : ${pending}`}>
            <Bell />
            {pending > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-white">{pending}</span>}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{pending > 0 ? `${pending} à valider` : "Aucune commande à valider"}</TooltipContent>
      </Tooltip>
      <Button onClick={onCreateOrder} aria-label="Nouvelle commande">
        <Plus />
        <span className="hidden sm:inline">Nouvelle commande</span>
      </Button>
    </div>
  );
}

/** L'administrateur agit au nom d'un restaurant (mode multi-établissements). */
function ImpersonationBanner() {
  const { user } = useAuth();
  const [active] = useState(() => !!localStorage.getItem("snackflow_impersonate"));
  const stop = trpc.support.stopImpersonating.useMutation({
    onSuccess: () => {
      localStorage.removeItem("snackflow_impersonate");
      window.location.href = "/support-dashboard";
    },
  });
  if (!active) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-100 px-4 py-2 text-[13px] text-amber-900 lg:px-6">
      <span className="flex items-center gap-2">
        <TriangleAlert className="size-4" />
        <span>Vous êtes connecté en tant que <strong>{user?.name || user?.email}</strong></span>
      </span>
      <Button size="sm" variant="outline" onClick={() => stop.mutate()} disabled={stop.isPending}>
        {stop.isPending && <Loader2 className="animate-spin" />}
        Retour à l'administration
      </Button>
    </div>
  );
}
