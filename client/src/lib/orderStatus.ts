import { Banknote, Bike, CheckCircle2, ChefHat, Clock, CreditCard, Phone, ShoppingBag, ThumbsUp, TriangleAlert, Undo2, XCircle, type LucideIcon } from "lucide-react";

type Look = { label: string; icon: LucideIcon; badge: string; color: string };

/** Présentation des statuts de commande, la même dans tout l'espace restaurateur. */
export const ORDER_STATUS: Record<string, Look> = {
  pending: { label: "À valider", icon: Clock, badge: "bg-amber-50 text-amber-800 ring-amber-200", color: "#d97706" },
  validated: { label: "Validée", icon: ThumbsUp, badge: "bg-blue-50 text-blue-700 ring-blue-200", color: "#2563eb" },
  preparing: { label: "En préparation", icon: ChefHat, badge: "bg-violet-50 text-violet-700 ring-violet-200", color: "#7c3aed" },
  ready: { label: "Prête", icon: CheckCircle2, badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", color: "#059669" },
  refused: { label: "Refusée", icon: XCircle, badge: "bg-red-50 text-red-700 ring-red-200", color: "#dc2626" },
};
export const orderStatus = (status: string): Look => ORDER_STATUS[status] ?? ORDER_STATUS.pending;

/** Étape suivante d'une commande, proposée en un clic. */
export const NEXT_STEP = {
  pending: { status: "validated", label: "Valider", icon: ThumbsUp },
  validated: { status: "preparing", label: "Préparer", icon: ChefHat },
  preparing: { status: "ready", label: "Marquer prête", icon: CheckCircle2 },
} as const;

export function paymentLook(order: { paymentStatus: string; orderType: string }): Omit<Look, "color"> {
  if (order.paymentStatus === "paid") return { label: "Payée en ligne", icon: CreditCard, badge: "bg-emerald-50 text-emerald-700 ring-emerald-200" };
  if (order.paymentStatus === "refunded") return { label: "Remboursée", icon: Undo2, badge: "bg-slate-100 text-slate-600 ring-slate-200" };
  if (order.paymentStatus === "refund_failed") return { label: "Remboursement à faire", icon: TriangleAlert, badge: "bg-red-50 text-red-700 ring-red-200" };
  return { label: order.orderType === "delivery" ? "À encaisser à la livraison" : "À encaisser", icon: Banknote, badge: "bg-slate-100 text-slate-700 ring-slate-200" };
}

/** Canaux de vente (couleurs contrôlées pour le daltonisme). */
export const CHANNELS = [
  { key: "pickup", label: "Retrait sur place", short: "Retrait", icon: ShoppingBag, color: "#2563eb", tint: "bg-blue-50 text-blue-600" },
  { key: "delivery", label: "Livraison", short: "Livraison", icon: Bike, color: "#e8590c", tint: "bg-orange-50 text-orange-600" },
  { key: "counter", label: "Comptoir et téléphone", short: "Comptoir", icon: Phone, color: "#0d9488", tint: "bg-teal-50 text-teal-600" },
] as const;

export const channelOf = (order: { isManual: boolean; orderType: string }) => (order.isManual ? "counter" : order.orderType);
