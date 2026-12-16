import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { eurosText, Field, parseEuros, SwitchField } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { euro, toDateTimeInput } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import type { Product } from "./ProductsTab";

const NONE = { promoPrice: null, promoStartDate: null, promoEndDate: null, isDailySpecial: false };

export function PromoDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const utils = trpc.useUtils();
  const [price, setPrice] = useState(product.promoPrice != null ? eurosText(product.promoPrice) : "");
  const [start, setStart] = useState(product.promoStartDate ? toDateTimeInput(product.promoStartDate) : "");
  const [end, setEnd] = useState(product.promoEndDate ? toDateTimeInput(product.promoEndDate) : "");
  const [dailySpecial, setDailySpecial] = useState(product.isDailySpecial);
  const save = trpc.products.updatePromo.useMutation({
    onSuccess: () => {
      utils.products.listAll.invalidate();
      toast.success("Promotion enregistrée");
      onClose();
    },
    onError: error => toast.error(error.message),
  });
  // L'heure saisie est celle du restaurant : on l'envoie avec son fuseau
  const iso = (value: string) => (value ? new Date(value).toISOString() : null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const promoPrice = price.trim() ? parseEuros(price) : null;
    if (price.trim() && promoPrice === null) return void toast.error("Le prix promotionnel n'est pas un montant valide");
    save.mutate({ id: product.id, promoPrice, promoStartDate: iso(start), promoEndDate: iso(end), isDailySpecial: dailySpecial });
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Promotion sur {product.name}</DialogTitle>
          <DialogDescription>Prix normal : {euro(product.price)}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <SwitchField label="Plat du jour" hint="Mis en avant sur votre page de commande" checked={dailySpecial} onChange={setDailySpecial} />
          <Field id="promoPrice" label="Prix promotionnel (€)" hint="Laissez vide pour garder le prix normal"><Input id="promoPrice" inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} placeholder="7,50" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="promoStart" label="Début"><Input id="promoStart" type="datetime-local" value={start} onChange={e => setStart(e.target.value)} /></Field>
            <Field id="promoEnd" label="Fin"><Input id="promoEnd" type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} /></Field>
          </div>
          <p className="text-xs text-muted-foreground">Sans dates, la promotion reste active jusqu'à ce que vous l'arrêtiez.</p>
          <DialogFooter>
            {(product.promoPrice != null || product.isDailySpecial) && (
              <Button type="button" variant="ghost" className="text-red-600 sm:mr-auto" disabled={save.isPending} onClick={() => save.mutate({ id: product.id, ...NONE })}>Arrêter la promotion</Button>
            )}
            <Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="animate-spin" />} Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
