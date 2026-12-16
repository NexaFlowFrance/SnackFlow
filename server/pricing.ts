/**
 * Règles de calcul d'une commande.
 *
 * Ces fonctions sont pures (aucun accès à la base) : le serveur s'en sert pour
 * recalculer lui-même chaque prix. Le navigateur n'envoie que des identifiants
 * et des quantités ; aucun montant venant du client n'est jamais utilisé.
 */

export const SLOT_MINUTES = 10;
export const MAX_QUANTITY_PER_ITEM = 50;
export const MAX_ITEMS_PER_ORDER = 60;

export type PricedProduct = {
  id: number;
  name: string;
  price: number;
  promoPrice: number | null;
  promoStartDate: Date | null;
  promoEndDate: Date | null;
  isAvailable: boolean;
  maxOptions: number;
  maxSauces: number;
  maxSupplements: number;
};

export type PricedSupplement = {
  id: number;
  name: string;
  type: string; // "option" | "sauce" | "supplement"
  price: number;
  isAvailable: boolean;
};

export type PricedVariant = {
  id: number;
  name: string;
  priceModifier: number;
  isAvailable: boolean;
};

export class OrderRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderRuleError";
  }
}

/** Une promotion est-elle active à cet instant ? */
export function isPromoActive(product: Pick<PricedProduct, "price" | "promoPrice" | "promoStartDate" | "promoEndDate">, now: Date): boolean {
  if (product.promoPrice === null || product.promoPrice === undefined) return false;
  if (product.promoPrice < 0 || product.promoPrice >= product.price) return false;
  if (product.promoStartDate && new Date(product.promoStartDate) > now) return false;
  if (product.promoEndDate && new Date(product.promoEndDate) < now) return false;
  return true;
}

/** Prix réellement facturé pour un produit : le prix promo s'il est actif, sinon le prix normal. */
export function effectiveProductPrice(product: Pick<PricedProduct, "price" | "promoPrice" | "promoStartDate" | "promoEndDate">, now: Date): number {
  return isPromoActive(product, now) ? (product.promoPrice as number) : product.price;
}

export type LineInput = {
  quantity: number;
  product: PricedProduct;
  variant?: PricedVariant | null;
  /** Suppléments choisis, déjà vérifiés comme proposés pour ce produit. */
  supplements: PricedSupplement[];
};

export type PricedLine = {
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  supplements: Array<{ name: string; price: number }>;
};

const TYPE_LIMITS: Array<{ type: string; field: "maxOptions" | "maxSauces" | "maxSupplements"; label: string }> = [
  { type: "option", field: "maxOptions", label: "option" },
  { type: "sauce", field: "maxSauces", label: "sauce" },
  { type: "supplement", field: "maxSupplements", label: "supplément" },
];

/** Calcule une ligne de commande et vérifie toutes les règles du produit. */
export function priceLine(line: LineInput, now: Date): PricedLine {
  const { product, variant, supplements, quantity } = line;

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY_PER_ITEM) {
    throw new OrderRuleError(`Quantité invalide pour « ${product.name} »`);
  }
  if (!product.isAvailable) {
    throw new OrderRuleError(`« ${product.name} » n'est plus disponible`);
  }
  if (variant && !variant.isAvailable) {
    throw new OrderRuleError(`« ${product.name} - ${variant.name} » n'est plus disponible`);
  }

  const seen = new Set<number>();
  for (const supplement of supplements) {
    if (seen.has(supplement.id)) throw new OrderRuleError(`Supplément en double sur « ${product.name} »`);
    seen.add(supplement.id);
    if (!supplement.isAvailable) throw new OrderRuleError(`« ${supplement.name} » n'est plus disponible`);
  }
  for (const { type, field, label } of TYPE_LIMITS) {
    const max = product[field];
    const chosen = supplements.filter(s => s.type === type).length;
    if (max > 0 && chosen > max) {
      throw new OrderRuleError(`« ${product.name} » : ${max} ${label}${max > 1 ? "s" : ""} maximum`);
    }
  }

  const supplementsTotal = supplements.reduce((sum, s) => sum + s.price, 0);
  const unitPrice = Math.max(0, effectiveProductPrice(product, now) + (variant?.priceModifier ?? 0)) + supplementsTotal;

  return {
    productId: product.id,
    productName: variant ? `${product.name} - ${variant.name}` : product.name,
    quantity,
    unitPrice,
    subtotal: unitPrice * quantity,
    supplements: supplements.map(s => ({ name: s.name, price: s.price })),
  };
}

/** Distance à vol d'oiseau entre deux points GPS, en kilomètres. */
export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export type DeliverySettings = {
  deliveryEnabled: boolean;
  deliveryMaxKm: number;
  deliveryBasePrice: number;
  deliveryPricePerKm: number;
  deliveryMinOrder: number;
  restaurantLat: string | null;
  restaurantLng: string | null;
};

/** Frais de livraison, avec contrôle de la zone et du minimum de commande. */
export function computeDeliveryCost(
  settings: DeliverySettings,
  itemsTotal: number,
  customer: { address?: string | null; lat?: number | null; lng?: number | null },
): number {
  if (!settings.deliveryEnabled) throw new OrderRuleError("Ce restaurant ne propose pas la livraison");
  if (!customer.address || !customer.address.trim()) throw new OrderRuleError("Adresse de livraison manquante");
  if (itemsTotal < settings.deliveryMinOrder) {
    throw new OrderRuleError(`Commande minimum de ${(settings.deliveryMinOrder / 100).toFixed(2)} € pour la livraison`);
  }

  const restaurantLat = settings.restaurantLat ? parseFloat(settings.restaurantLat) : NaN;
  const restaurantLng = settings.restaurantLng ? parseFloat(settings.restaurantLng) : NaN;
  const hasCoordinates =
    typeof customer.lat === "number" && typeof customer.lng === "number" &&
    Number.isFinite(restaurantLat) && Number.isFinite(restaurantLng);

  // Sans coordonnées GPS, seul le forfait de base s'applique
  if (!hasCoordinates) return settings.deliveryBasePrice;

  const distanceKm = haversineDistanceKm(restaurantLat, restaurantLng, customer.lat as number, customer.lng as number);
  if (distanceKm > settings.deliveryMaxKm) {
    throw new OrderRuleError(`Adresse hors zone de livraison (max ${settings.deliveryMaxKm} km)`);
  }
  return settings.deliveryBasePrice + Math.ceil(distanceKm) * settings.deliveryPricePerKm;
}

export type OpeningRange = { dayOfWeek: number; openTime: string; closeTime: string; isClosed: boolean };

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/**
 * Le restaurant est-il ouvert à cette heure ?
 * Si aucun horaire n'est enregistré, on considère qu'il accepte les commandes à toute heure.
 * Gère les fermetures après minuit (ex. 18:00 → 02:00).
 */
export function isWithinOpeningHours(hours: OpeningRange[], time: Date): boolean {
  if (hours.length === 0) return true;

  const day = time.getDay();
  const minutes = time.getHours() * 60 + time.getMinutes();
  const previousDay = (day + 6) % 7;

  return hours.some(range => {
    if (range.isClosed) return false;
    const open = toMinutes(range.openTime);
    const close = toMinutes(range.closeTime);
    if (close > open) return range.dayOfWeek === day && minutes >= open && minutes < close;
    // Plage qui passe minuit : ouverte le soir du jour J, et le matin du jour J+1
    return (range.dayOfWeek === day && minutes >= open) || (range.dayOfWeek === previousDay && minutes < close);
  });
}

/** Remise d'un code promo, plafonnée au montant des articles. */
export function computePromoDiscount(promo: { type: string; value: number }, itemsTotal: number): number {
  const raw = promo.type === "percentage" ? Math.floor((itemsTotal * promo.value) / 100) : promo.value;
  return Math.max(0, Math.min(raw, itemsTotal));
}

/** Remise d'une récompense fidélité, plafonnée au montant restant à payer pour les articles. */
export function computeRewardDiscount(reward: { type: string; value: number }, amount: number): number {
  const raw = reward.type === "percentage" ? Math.floor((amount * reward.value) / 100) : reward.value;
  return Math.max(0, Math.min(raw, amount));
}
