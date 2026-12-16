import { useEffect, useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { euro } from "@/lib/format";
import type { CartItem, MenuProduct, MenuSupplement, MenuVariant } from "./types";

type Props = {
  product: MenuProduct | null;
  /** Variantes disponibles pour ce produit (tailles, formats…). */
  variants: MenuVariant[];
  /** Suppléments proposés sur ce produit. */
  supplements: MenuSupplement[];
  themeColor: string;
  onClose: () => void;
  onAdd: (item: CartItem) => void;
};

const GROUPS = [
  { type: "option", title: "Options", limit: "maxOptions" },
  { type: "sauce", title: "Sauces", limit: "maxSauces" },
  { type: "supplement", title: "Suppléments", limit: "maxSupplements" },
] as const;

/** Fenêtre de personnalisation d'un produit : variante, suppléments, quantité, commentaire. */
export function CustomizeDialog({ product, variants, supplements, themeColor, onClose, onAdd }: Props) {
  const [variantId, setVariantId] = useState<number | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [comment, setComment] = useState("");

  // Remise à zéro à chaque nouveau produit ; la première variante est présélectionnée
  useEffect(() => {
    setVariantId(variants[0]?.id ?? null);
    setSelected([]);
    setQuantity(1);
    setComment("");
  }, [product?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const variant = variants.find(v => v.id === variantId) ?? null;
  const chosen = useMemo(() => supplements.filter(s => selected.includes(s.id)), [supplements, selected]);

  if (!product) return null;

  const unitPrice =
    Math.max(0, product.effectivePrice + (variant?.priceModifier ?? 0)) + chosen.reduce((sum, s) => sum + s.price, 0);

  const toggle = (id: number) => setSelected(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));

  const add = () => {
    onAdd({
      key: `${product.id}-${Date.now()}`,
      productId: product.id,
      variantId: variant?.id,
      name: variant ? `${product.name} - ${variant.name}` : product.name,
      unitPrice,
      quantity,
      comment: comment.trim() || undefined,
      supplements: chosen.map(s => ({ id: s.id, name: s.name })),
    });
  };

  const personalizable = variants.length > 0 || supplements.length > 0;

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto scrollbar-hide">
        <DialogHeader>
          <DialogTitle>{personalizable ? `Personnalisez votre ${product.name}` : product.name}</DialogTitle>
          <DialogDescription>
            {personalizable ? "Choisissez vos options, puis ajoutez au panier." : product.description || "Ajoutez ce produit à votre panier."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {variants.length > 0 && (
            <section>
              <h3 className="font-semibold mb-2 text-sm text-gray-700">Format</h3>
              <div className="space-y-2">
                {variants.map(v => (
                  <label
                    key={v.id}
                    className="flex items-center justify-between gap-3 p-3 border rounded-lg cursor-pointer transition-colors"
                    style={v.id === variantId ? { borderColor: themeColor, backgroundColor: `${themeColor}0d` } : undefined}
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="variant"
                        checked={v.id === variantId}
                        onChange={() => setVariantId(v.id)}
                        className="w-4 h-4"
                        style={{ accentColor: themeColor }}
                      />
                      <span className="font-medium">{v.name}</span>
                    </span>
                    <span className="text-sm text-gray-600">
                      {euro(Math.max(0, product.effectivePrice + v.priceModifier))}
                    </span>
                  </label>
                ))}
              </div>
            </section>
          )}

          {GROUPS.map(group => {
            const items = supplements.filter(s => (s.type || "option") === group.type);
            if (items.length === 0) return null;
            const max = product[group.limit];
            const count = chosen.filter(s => (s.type || "option") === group.type).length;

            return (
              <section key={group.type}>
                <h3 className="font-semibold mb-2 text-sm text-gray-700">
                  {group.title}
                  {max > 0 && (
                    <span className="ml-2 text-xs font-normal text-gray-500">
                      ({count}/{max})
                    </span>
                  )}
                </h3>
                <div className="space-y-2">
                  {items.map(supplement => {
                    const checked = selected.includes(supplement.id);
                    const blocked = max > 0 && count >= max && !checked;
                    return (
                      <label
                        key={supplement.id}
                        className={`flex items-center justify-between gap-3 p-3 border rounded-lg transition-colors ${
                          blocked ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
                        }`}
                        style={checked ? { borderColor: themeColor, backgroundColor: `${themeColor}0d` } : undefined}
                      >
                        <span className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={blocked}
                            onChange={() => toggle(supplement.id)}
                            className="w-4 h-4"
                            style={{ accentColor: themeColor }}
                          />
                          <span className="font-medium">{supplement.name}</span>
                        </span>
                        {supplement.price > 0 && (
                          <span className="text-sm" style={{ color: themeColor }}>
                            +{euro(supplement.price)}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </section>
            );
          })}

          <div className="pt-4 border-t space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-medium">Quantité</span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setQuantity(q => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  aria-label="Diminuer la quantité"
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="w-10 text-center font-semibold">{quantity}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setQuantity(q => Math.min(50, q + 1))}
                  aria-label="Augmenter la quantité"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div>
              <Label htmlFor="item-comment" className="text-sm font-medium">
                Une précision ? (facultatif)
              </Label>
              <Input
                id="item-comment"
                value={comment}
                maxLength={300}
                onChange={e => setComment(e.target.value)}
                placeholder="Ex. : sans oignon, bien cuit, sauce à part…"
                className="mt-1"
              />
            </div>
          </div>
        </div>

        <div className="flex gap-2 pt-2">
          <Button variant="outline" onClick={onClose} className="flex-1">
            Annuler
          </Button>
          <Button onClick={add} className="flex-[2] text-white" style={{ background: themeColor }}>
            <Plus className="mr-2 h-4 w-4" />
            Ajouter · {euro(unitPrice * quantity)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
