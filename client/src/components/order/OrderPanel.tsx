import { CreditCard, Gift, Loader2, MapPin, Minus, Plus, ShoppingCart, Star, Store, Tag, Trash2, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { euro, hourMinute } from "@/lib/format";
import type { CartItem, LoyaltyBalance, PublicSnack } from "./types";

export type OrderForm = {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  orderType: "pickup" | "delivery";
  deliveryAddress: string;
  pickupTime: string;
  notes: string;
  promoCode: string;
  rewardId: number | null;
  payOnline: boolean;
};

export type Totals = {
  items: number;
  promoDiscount: number;
  rewardDiscount: number;
  delivery: number;
  total: number;
};

type Props = {
  /** Préfixe des identifiants HTML : le panneau existe deux fois (ordinateur et mobile). */
  idPrefix: string;
  snack: PublicSnack;
  themeColor: string;
  cart: CartItem[];
  onQuantity: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
  form: OrderForm;
  onChange: (patch: Partial<OrderForm>) => void;
  totals: Totals;
  slots: Array<{ time: Date }>;
  loyalty: LoyaltyBalance | undefined;
  promo: { status: "idle" | "checking" | "valid" | "invalid"; message?: string };
  onApplyPromo: () => void;
  delivery: { checking: boolean; distanceKm: number | null; outOfZone: boolean };
  onLocateAddress: () => void;
  submitting: boolean;
  onSubmit: () => void;
};

/** Panier + formulaire de commande. Utilisé tel quel sur ordinateur (colonne) et sur mobile (fenêtre). */
export function OrderPanel(props: Props) {
  const { idPrefix: id, snack, themeColor, cart, form, onChange, totals, slots, loyalty, promo, delivery } = props;
  const isDelivery = form.orderType === "delivery";
  const willPayOnline = snack.paymentMode === "online" || (snack.paymentMode === "choice" && form.payOnline);
  const closed = slots.length === 0;

  const choice = (active: boolean) =>
    `flex flex-col items-center justify-center gap-1 rounded-lg border-2 p-3 text-sm font-medium transition-colors ${
      active ? "" : "border-gray-200 text-gray-500 hover:border-gray-300"
    }`;
  const activeStyle = (active: boolean) =>
    active ? { borderColor: themeColor, color: themeColor, backgroundColor: `${themeColor}0d` } : undefined;

  return (
    <div className="space-y-6">
      {/* ------------------------------------------------------------ Panier */}
      <section>
        <h2 className="flex items-center gap-2 font-semibold mb-3">
          <ShoppingCart className="h-5 w-5" />
          Mon panier
        </h2>
        {cart.length === 0 ? (
          <p className="text-gray-500 text-sm text-center py-4">Votre panier est vide</p>
        ) : (
          <div className="space-y-3">
            {cart.map(item => (
              <div key={item.key} className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">{item.name}</p>
                  {item.supplements.length > 0 && (
                    <p className="text-xs text-gray-500">+ {item.supplements.map(s => s.name).join(", ")}</p>
                  )}
                  {item.comment && <p className="text-xs text-orange-600 italic">« {item.comment} »</p>}
                  <p className="text-sm text-gray-600">{euro(item.unitPrice * item.quantity)}</p>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => props.onQuantity(item.key, -1)} aria-label="Retirer un">
                    <Minus className="h-3 w-3" />
                  </Button>
                  <span className="w-6 text-center font-medium text-sm">{item.quantity}</span>
                  <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => props.onQuantity(item.key, 1)} aria-label="Ajouter un">
                    <Plus className="h-3 w-3" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-red-600" onClick={() => props.onRemove(item.key)} aria-label="Supprimer">
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}

            <Separator />
            {(totals.promoDiscount > 0 || totals.rewardDiscount > 0 || totals.delivery > 0) && (
              <div className="space-y-1 text-sm">
                <div className="flex justify-between text-gray-500">
                  <span>Sous-total</span>
                  <span>{euro(totals.items)}</span>
                </div>
                {totals.promoDiscount > 0 && (
                  <div className="flex justify-between text-green-600 font-medium">
                    <span>Code promo</span>
                    <span>-{euro(totals.promoDiscount)}</span>
                  </div>
                )}
                {totals.rewardDiscount > 0 && (
                  <div className="flex justify-between text-green-600 font-medium">
                    <span>Récompense fidélité</span>
                    <span>-{euro(totals.rewardDiscount)}</span>
                  </div>
                )}
                {totals.delivery > 0 && (
                  <div className="flex justify-between text-gray-500">
                    <span>Livraison</span>
                    <span>+{euro(totals.delivery)}</span>
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-between items-center font-bold text-lg">
              <span>Total</span>
              <span style={{ color: themeColor }}>{euro(totals.total)}</span>
            </div>
          </div>
        )}
      </section>

      <Separator />

      {/* -------------------------------------------------------- Formulaire */}
      <section className="space-y-4">
        <h2 className="font-semibold">{isDelivery ? "Votre livraison" : "Votre retrait"}</h2>

        {snack.deliveryEnabled && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onChange({ orderType: "pickup" })} className={choice(!isDelivery)} style={activeStyle(!isDelivery)}>
              <Store className="h-5 w-5" />
              Retrait sur place
            </button>
            <button type="button" onClick={() => onChange({ orderType: "delivery" })} className={choice(isDelivery)} style={activeStyle(isDelivery)}>
              <Truck className="h-5 w-5" />
              Livraison
            </button>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-name`}>Nom *</Label>
          <Input id={`${id}-name`} autoComplete="name" maxLength={80} value={form.customerName} onChange={e => onChange({ customerName: e.target.value })} placeholder="Votre nom" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-phone`}>Téléphone</Label>
          <Input id={`${id}-phone`} type="tel" autoComplete="tel" maxLength={30} value={form.customerPhone} onChange={e => onChange({ customerPhone: e.target.value })} placeholder="06 12 34 56 78" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-email`}>Email</Label>
          <Input id={`${id}-email`} type="email" autoComplete="email" maxLength={320} value={form.customerEmail} onChange={e => onChange({ customerEmail: e.target.value })} placeholder="email@exemple.fr" />
          <p className="text-xs text-gray-500 mt-1">Pour recevoir la confirmation et cumuler vos points de fidélité.</p>
        </div>

        {isDelivery && (
          <div className="space-y-2">
            <Label htmlFor={`${id}-address`}>Adresse de livraison *</Label>
            <div className="flex gap-2">
              <Input id={`${id}-address`} autoComplete="street-address" maxLength={300} value={form.deliveryAddress} onChange={e => onChange({ deliveryAddress: e.target.value })} placeholder="10 rue de la Paix, 57000 Metz" className="flex-1" />
              <Button type="button" variant="outline" size="icon" onClick={props.onLocateAddress} disabled={delivery.checking || !form.deliveryAddress.trim()} title="Calculer les frais de livraison">
                {delivery.checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
              </Button>
            </div>
            {delivery.outOfZone ? (
              <p className="text-sm text-red-600">Adresse hors zone de livraison ({snack.deliveryMaxKm} km maximum).</p>
            ) : delivery.distanceKm !== null ? (
              <p className="text-sm text-green-700 font-medium">
                Environ {delivery.distanceKm.toFixed(1)} km · frais de livraison : {euro(totals.delivery)}
              </p>
            ) : (
              <p className="text-xs text-gray-500">
                Minimum de commande : {euro(snack.deliveryMinOrder)} · frais à partir de {euro(snack.deliveryBasePrice)}
              </p>
            )}
          </div>
        )}

        {loyalty?.program?.enabled && loyalty.customer && (
          <div className="rounded-lg border-2 p-4 space-y-3" style={{ borderColor: `${themeColor}33`, backgroundColor: `${themeColor}0d` }}>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold">
                <Star className="h-5 w-5 text-yellow-500 fill-yellow-500" />
                {loyalty.customer.points} points disponibles
              </span>
              <Gift className="h-5 w-5" style={{ color: themeColor }} />
            </div>
            {loyalty.rewards.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor={`${id}-reward`}>Utiliser mes points</Label>
                <Select value={form.rewardId?.toString() ?? "none"} onValueChange={value => onChange({ rewardId: value === "none" ? null : parseInt(value, 10) })}>
                  <SelectTrigger id={`${id}-reward`}>
                    <SelectValue placeholder="Choisir une récompense" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Aucune récompense</SelectItem>
                    {loyalty.rewards.map(reward => {
                      const affordable = loyalty.customer!.points >= reward.pointsCost;
                      return (
                        <SelectItem key={reward.id} value={reward.id.toString()} disabled={!affordable}>
                          {reward.name} ({reward.pointsCost} pts){!affordable && " · pas assez de points"}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-time`}>{isDelivery ? "Heure de livraison souhaitée *" : "Heure de retrait souhaitée *"}</Label>
          {closed ? (
            <p className="text-sm text-red-600 mt-2">
              Aucun créneau disponible aujourd'hui : le restaurant est fermé, ou tous les créneaux sont complets.
            </p>
          ) : (
            <Select value={form.pickupTime} onValueChange={pickupTime => onChange({ pickupTime })}>
              <SelectTrigger id={`${id}-time`}>
                <SelectValue placeholder="Choisissez un créneau" />
              </SelectTrigger>
              <SelectContent>
                {slots.map(slot => {
                  const iso = new Date(slot.time).toISOString();
                  return (
                    <SelectItem key={iso} value={iso}>
                      {hourMinute(slot.time)}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-promo`} className="flex items-center gap-1">
            <Tag className="h-3.5 w-3.5" />
            Code promo
          </Label>
          <div className="flex gap-2 mt-1">
            <Input id={`${id}-promo`} maxLength={40} value={form.promoCode} onChange={e => onChange({ promoCode: e.target.value.toUpperCase() })} placeholder="Votre code" className="flex-1" />
            <Button type="button" variant="outline" onClick={props.onApplyPromo} disabled={!form.promoCode.trim() || promo.status === "checking" || !form.customerEmail.trim()}>
              {promo.status === "checking" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Appliquer"}
            </Button>
          </div>
          {promo.status === "valid" && <p className="text-sm text-green-600 font-medium mt-1">Code appliqué : -{euro(totals.promoDiscount)}</p>}
          {promo.status === "invalid" && <p className="text-sm text-red-500 mt-1">{promo.message || "Code invalide"}</p>}
          {form.promoCode && !form.customerEmail.trim() && (
            <p className="text-xs text-gray-500 mt-1">Renseignez votre email pour utiliser un code promo.</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-notes`}>Remarque (facultatif)</Label>
          <Textarea id={`${id}-notes`} maxLength={500} value={form.notes} onChange={e => onChange({ notes: e.target.value })} placeholder="Allergie, code d'entrée, précision…" rows={2} />
        </div>

        {snack.paymentMode === "choice" && (
          <div className="space-y-1.5">
            <Label>Paiement</Label>
            <div className="grid grid-cols-2 gap-2 mt-1">
              <button type="button" onClick={() => onChange({ payOnline: true })} className={choice(form.payOnline)} style={activeStyle(form.payOnline)}>
                <CreditCard className="h-5 w-5" />
                En ligne, maintenant
              </button>
              <button type="button" onClick={() => onChange({ payOnline: false })} className={choice(!form.payOnline)} style={activeStyle(!form.payOnline)}>
                <Store className="h-5 w-5" />
                {isDelivery ? "À la livraison" : "Sur place"}
              </button>
            </div>
          </div>
        )}

        <Button className="w-full text-white" size="lg" onClick={props.onSubmit} disabled={props.submitting || cart.length === 0 || closed} style={{ background: themeColor }}>
          {props.submitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Envoi en cours…
            </>
          ) : closed ? (
            "Restaurant fermé"
          ) : willPayOnline && totals.total > 0 ? (
            `Payer ${euro(totals.total)}`
          ) : (
            `Commander · ${euro(totals.total)}`
          )}
        </Button>
        <p className="text-xs text-gray-500 text-center">
          {willPayOnline && totals.total > 0
            ? `Paiement sécurisé par ${snack.paymentProviderLabel ?? "notre prestataire"} : vous serez redirigé vers sa page de paiement.`
            : isDelivery
              ? "Vous réglerez à la livraison."
              : "Vous réglerez sur place, au retrait."}
        </p>
      </section>
    </div>
  );
}
