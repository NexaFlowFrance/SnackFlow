import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../../server/routers";

type Outputs = inferRouterOutputs<AppRouter>;

export type PublicSnack = Outputs["snacks"]["getBySlug"];
export type MenuProduct = Outputs["products"]["listBySnack"][number];
export type MenuSupplement = Outputs["supplements"]["available"][number];
export type MenuVariant = Outputs["variants"]["listBySnack"][number];
export type LoyaltyBalance = Outputs["loyalty"]["getCustomerBalance"];

/** Une ligne du panier. Les prix servent à l'affichage : le serveur recalcule tout. */
export type CartItem = {
  /** Identifiant local de la ligne (pour les listes React). */
  key: string;
  productId: number;
  variantId?: number;
  name: string;
  /** Prix unitaire affiché, suppléments et variante compris, en centimes. */
  unitPrice: number;
  quantity: number;
  comment?: string;
  supplements: Array<{ id: number; name: string }>;
};

/** Ajoute une ligne au panier ; deux ajouts strictement identiques sont regroupés. */
export function addToCart(cart: CartItem[], item: CartItem): CartItem[] {
  const signature = (line: CartItem) => JSON.stringify([line.productId, line.variantId, line.comment, line.supplements.map(s => s.id).sort()]);
  const same = cart.find(other => signature(other) === signature(item));
  if (!same) return [...cart, item];
  return cart.map(other => (other === same ? { ...other, quantity: Math.min(50, other.quantity + item.quantity) } : other));
}

export const cartCount = (cart: CartItem[]) => cart.reduce((sum, item) => sum + item.quantity, 0);
export const cartTotal = (cart: CartItem[]) => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
