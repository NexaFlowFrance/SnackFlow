import {
  BarChart3, ClipboardList, Clock, CreditCard, FolderTree, Gift, History, LayoutDashboard, Mail, QrCode, Scale, Settings,
  ShoppingBag, SlidersHorizontal, Store, TicketPercent, TriangleAlert, Truck, UserRound, Users, UtensilsCrossed, type LucideIcon,
} from "lucide-react";

export type NavItem = { label: string; icon: LucideIcon; path: string };
export type NavSection = { title?: string; items: NavItem[] };

/** Menu du restaurant. Un chemin avec « # » ouvre directement l'onglet correspondant. */
export const RESTAURANT_NAV: NavSection[] = [
  { items: [{ label: "Tableau de bord", icon: LayoutDashboard, path: "/dashboard" }] },
  {
    title: "Service",
    items: [
      { label: "Commandes", icon: ClipboardList, path: "/orders" },
      { label: "Historique", icon: History, path: "/orders#historique" },
    ],
  },
  {
    title: "Carte",
    items: [
      { label: "Produits", icon: UtensilsCrossed, path: "/manage" },
      { label: "Catégories", icon: FolderTree, path: "/manage#categories" },
      { label: "Options et sauces", icon: SlidersHorizontal, path: "/manage#options" },
    ],
  },
  {
    title: "Clients",
    items: [
      { label: "Clientèle", icon: Users, path: "/customers" },
      { label: "Fidélité", icon: Gift, path: "/settings#fidelite" },
      { label: "Codes promo", icon: TicketPercent, path: "/settings#promos" },
    ],
  },
  {
    title: "Gestion",
    items: [
      { label: "Statistiques", icon: BarChart3, path: "/statistics" },
      { label: "Réglages", icon: Settings, path: "/settings" },
    ],
  },
];

/** Onglets des réglages, dans l'ordre d'affichage. La clé est l'ancre de l'adresse (/settings#paiement). */
export const SETTINGS = {
  restaurant: { label: "Restaurant", description: "Coordonnées, apparence et prise de commande", icon: Store },
  horaires: { label: "Horaires", description: "Quand vos clients peuvent commander", icon: Clock },
  paiement: { label: "Paiement", description: "Encaissement en ligne et sur place", icon: CreditCard },
  livraison: { label: "Livraison", description: "Zone, tarifs et commande minimum", icon: Truck },
  fidelite: { label: "Fidélité", description: "Points et récompenses pour vos habitués", icon: Gift },
  promos: { label: "Codes promo", description: "Remises à utiliser au moment de commander", icon: TicketPercent },
  emails: { label: "Emails", description: "Envoi des confirmations et annonces à vos clients", icon: Mail },
  equipe: { label: "Équipe", description: "Un accès pour chaque personne ou tablette", icon: Users },
  partage: { label: "Lien et QR code", description: "Pour que vos clients trouvent votre page de commande", icon: QrCode },
  legal: { label: "Textes légaux", description: "Mentions légales et conditions de vente", icon: Scale },
} satisfies Record<string, { label: string; description: string; icon: LucideIcon }>;
export type SettingsTab = keyof typeof SETTINGS;

/** Menu de l'administrateur (mode multi-établissements) : sections de la console. */
export const ADMIN_NAV: NavSection[] = [
  { items: [{ label: "Vue d'ensemble", icon: LayoutDashboard, path: "/support-dashboard" }] },
  {
    title: "Établissements",
    items: [
      { label: "Restaurants", icon: Store, path: "/support-dashboard#snacks" },
      { label: "Utilisateurs", icon: Users, path: "/support-dashboard#users" },
      { label: "Commandes", icon: ShoppingBag, path: "/support-dashboard#orders" },
    ],
  },
  {
    title: "Suivi",
    items: [
      { label: "Anomalies", icon: TriangleAlert, path: "/support-dashboard#anomalies" },
    ],
  },
];

export const ACCOUNT_ITEM: NavItem = { label: "Mon compte", icon: UserRound, path: "/my-account" };

/** Entrée du menu correspondant à l'adresse : l'onglet exact s'il existe, sinon la page. */
export function findActive(sections: NavSection[], location: string, hash: string) {
  let page: { section?: string; item: NavItem } | undefined;
  for (const section of sections) {
    for (const item of section.items) {
      const [path, tab = ""] = item.path.split("#");
      if (path !== location) continue;
      if (tab && tab === hash) return { section: section.title, item };
      if (!tab) page = { section: section.title, item };
    }
  }
  return page;
}
