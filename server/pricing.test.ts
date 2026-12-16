import { describe, expect, it } from "vitest";
import {
  OrderRuleError,
  computeDeliveryCost,
  computePromoDiscount,
  computeRewardDiscount,
  effectiveProductPrice,
  isPromoActive,
  isWithinOpeningHours,
  priceLine,
  type PricedProduct,
  type PricedSupplement,
} from "./pricing";

const NOW = new Date("2026-06-15T12:00:00");

const burger: PricedProduct = {
  id: 1,
  name: "Burger",
  price: 850,
  promoPrice: null,
  promoStartDate: null,
  promoEndDate: null,
  isAvailable: true,
  maxOptions: 0,
  maxSauces: 2,
  maxSupplements: 0,
};

const sauce = (id: number, name = `Sauce ${id}`): PricedSupplement => ({ id, name, type: "sauce", price: 0, isAvailable: true });
const bacon: PricedSupplement = { id: 10, name: "Bacon", type: "supplement", price: 150, isAvailable: true };

describe("prix promotionnel", () => {
  it("applique le prix promo quand il est actif", () => {
    expect(effectiveProductPrice({ ...burger, promoPrice: 700 }, NOW)).toBe(700);
  });

  it("ignore une promo pas encore commencée ou terminée", () => {
    const future = { ...burger, promoPrice: 700, promoStartDate: new Date("2026-06-16T00:00:00") };
    const past = { ...burger, promoPrice: 700, promoEndDate: new Date("2026-06-14T00:00:00") };
    expect(isPromoActive(future, NOW)).toBe(false);
    expect(isPromoActive(past, NOW)).toBe(false);
    expect(effectiveProductPrice(past, NOW)).toBe(850);
  });

  it("ignore un prix promo supérieur ou égal au prix normal, ou négatif", () => {
    expect(effectiveProductPrice({ ...burger, promoPrice: 900 }, NOW)).toBe(850);
    expect(effectiveProductPrice({ ...burger, promoPrice: -100 }, NOW)).toBe(850);
  });
});

describe("calcul d'une ligne de commande", () => {
  it("additionne produit, variante et suppléments, puis multiplie par la quantité", () => {
    const line = priceLine(
      {
        quantity: 2,
        product: burger,
        variant: { id: 5, name: "XL", priceModifier: 200, isAvailable: true },
        supplements: [sauce(1), bacon],
      },
      NOW,
    );
    expect(line.unitPrice).toBe(850 + 200 + 150);
    expect(line.subtotal).toBe(2400);
    expect(line.productName).toBe("Burger - XL");
    expect(line.supplements).toEqual([
      { name: "Sauce 1", price: 0 },
      { name: "Bacon", price: 150 },
    ]);
  });

  it("n'utilise que les prix connus du serveur", () => {
    // Un supplément « gratuit » ne peut pas devenir négatif : son prix vient de la base
    const line = priceLine({ quantity: 1, product: burger, supplements: [bacon] }, NOW);
    expect(line.subtotal).toBe(1000);
  });

  it("refuse un produit indisponible", () => {
    expect(() => priceLine({ quantity: 1, product: { ...burger, isAvailable: false }, supplements: [] }, NOW)).toThrow(OrderRuleError);
  });

  it("refuse une quantité nulle, négative, décimale ou démesurée", () => {
    for (const quantity of [0, -1, 1.5, 51]) {
      expect(() => priceLine({ quantity, product: burger, supplements: [] }, NOW)).toThrow(OrderRuleError);
    }
  });

  it("respecte le nombre maximum de sauces", () => {
    expect(() => priceLine({ quantity: 1, product: burger, supplements: [sauce(1), sauce(2), sauce(3)] }, NOW)).toThrow(/2 sauces maximum/);
    expect(() => priceLine({ quantity: 1, product: burger, supplements: [sauce(1), sauce(2)] }, NOW)).not.toThrow();
  });

  it("refuse un supplément en double ou indisponible", () => {
    expect(() => priceLine({ quantity: 1, product: burger, supplements: [sauce(1), sauce(1)] }, NOW)).toThrow(/double/);
    expect(() => priceLine({ quantity: 1, product: burger, supplements: [{ ...bacon, isAvailable: false }] }, NOW)).toThrow(OrderRuleError);
  });

  it("ne descend jamais sous zéro avec une variante moins chère", () => {
    const line = priceLine(
      { quantity: 1, product: burger, variant: { id: 6, name: "Mini", priceModifier: -5000, isAvailable: true }, supplements: [] },
      NOW,
    );
    expect(line.unitPrice).toBe(0);
  });
});

describe("frais de livraison", () => {
  const settings = {
    deliveryEnabled: true,
    deliveryMaxKm: 5,
    deliveryBasePrice: 200,
    deliveryPricePerKm: 100,
    deliveryMinOrder: 1000,
    restaurantLat: "49.1193",
    restaurantLng: "6.1757",
  };

  it("applique le forfait de base plus le prix au kilomètre entamé", () => {
    // ~1,1 km au nord du restaurant
    const cost = computeDeliveryCost(settings, 2000, { address: "8 avenue Foch", lat: 49.1293, lng: 6.1757 });
    expect(cost).toBe(200 + 2 * 100);
  });

  it("n'applique que le forfait de base sans coordonnées GPS", () => {
    expect(computeDeliveryCost(settings, 2000, { address: "8 avenue Foch" })).toBe(200);
  });

  it("refuse une adresse hors zone", () => {
    expect(() => computeDeliveryCost(settings, 2000, { address: "Paris", lat: 48.8566, lng: 2.3522 })).toThrow(/hors zone/);
  });

  it("refuse sous le minimum de commande, sans adresse, ou si la livraison est désactivée", () => {
    expect(() => computeDeliveryCost(settings, 500, { address: "8 avenue Foch" })).toThrow(/minimum/);
    expect(() => computeDeliveryCost(settings, 2000, { address: "  " })).toThrow(/Adresse/);
    expect(() => computeDeliveryCost({ ...settings, deliveryEnabled: false }, 2000, { address: "x" })).toThrow(/livraison/);
  });
});

describe("horaires d'ouverture", () => {
  const monday = (hhmm: string) => new Date(`2026-06-15T${hhmm}:00`); // un lundi
  const tuesday = (hhmm: string) => new Date(`2026-06-16T${hhmm}:00`);
  const hours = [{ dayOfWeek: 1, openTime: "11:00", closeTime: "14:00", isClosed: false }];

  it("accepte une heure dans la plage, refuse en dehors", () => {
    expect(isWithinOpeningHours(hours, monday("11:00"))).toBe(true);
    expect(isWithinOpeningHours(hours, monday("13:59"))).toBe(true);
    expect(isWithinOpeningHours(hours, monday("14:00"))).toBe(false);
    expect(isWithinOpeningHours(hours, monday("10:59"))).toBe(false);
    expect(isWithinOpeningHours(hours, tuesday("12:00"))).toBe(false);
  });

  it("gère une fermeture après minuit", () => {
    const night = [{ dayOfWeek: 1, openTime: "18:00", closeTime: "02:00", isClosed: false }];
    expect(isWithinOpeningHours(night, monday("23:30"))).toBe(true);
    expect(isWithinOpeningHours(night, tuesday("01:30"))).toBe(true);
    expect(isWithinOpeningHours(night, tuesday("02:30"))).toBe(false);
    expect(isWithinOpeningHours(night, monday("01:30"))).toBe(false);
  });

  it("ignore un jour marqué fermé", () => {
    expect(isWithinOpeningHours([{ ...hours[0], isClosed: true }], monday("12:00"))).toBe(false);
  });

  it("accepte toute heure si aucun horaire n'est enregistré", () => {
    expect(isWithinOpeningHours([], monday("03:00"))).toBe(true);
  });
});

describe("remises", () => {
  it("calcule un code promo en pourcentage ou en montant, plafonné au total", () => {
    expect(computePromoDiscount({ type: "percentage", value: 10 }, 2550)).toBe(255);
    expect(computePromoDiscount({ type: "discount", value: 500 }, 2550)).toBe(500);
    expect(computePromoDiscount({ type: "discount", value: 5000 }, 2550)).toBe(2550);
    expect(computePromoDiscount({ type: "percentage", value: 250 }, 1000)).toBe(1000);
  });

  it("calcule une récompense fidélité sans jamais dépasser le reste à payer", () => {
    expect(computeRewardDiscount({ type: "free_product", value: 250 }, 1000)).toBe(250);
    expect(computeRewardDiscount({ type: "discount", value: 500 }, 300)).toBe(300);
    expect(computeRewardDiscount({ type: "percentage", value: 20 }, 1000)).toBe(200);
    expect(computeRewardDiscount({ type: "discount", value: 500 }, 0)).toBe(0);
  });
});
