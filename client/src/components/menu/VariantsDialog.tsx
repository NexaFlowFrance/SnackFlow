import { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Field, parseEuros } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { euro } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import type { Product } from "./ProductsTab";

/** Variantes d'un produit (tailles, cuissons), avec leur écart de prix. */
export function VariantsDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const utils = trpc.useUtils();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const { data: all = [] } = trpc.variants.list.useQuery();
  const variants = all.filter(variant => variant.productId === product.id);
  const refresh = () => utils.variants.list.invalidate();
  const onError = (error: { message: string }) => {
    toast.error(error.message);
  };
  const create = trpc.variants.create.useMutation({
    onSuccess: () => {
      refresh();
      setName("");
      setPrice("");
    },
    onError,
  });
  const remove = trpc.variants.delete.useMutation({ onSuccess: refresh, onError });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const priceModifier = price.trim() ? parseEuros(price) : 0;
    if (priceModifier === null) return void toast.error("L'écart de prix n'est pas un montant valide");
    create.mutate({ productId: product.id, name: name.trim(), priceModifier });
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Variantes de {product.name}</DialogTitle>
          <DialogDescription>Tailles, cuissons, portions : le client en choisit une. Prix de base : {euro(product.price)}.</DialogDescription>
        </DialogHeader>
        {variants.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {variants.map(variant => (
              <li key={variant.id} className="flex items-center gap-3 py-1.5 pl-4 pr-1.5 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium">{variant.name}</span>
                <span className="tabular-nums text-muted-foreground">{euro(product.price + variant.priceModifier)}</span>
                <Button variant="ghost" size="icon" disabled={remove.isPending} onClick={() => remove.mutate({ id: variant.id })} aria-label={`Supprimer ${variant.name}`}><Trash2 /></Button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={submit} className="grid items-start gap-3 sm:grid-cols-[1fr_9rem_auto]">
          <Field id="variantName" label="Nom"><Input id="variantName" required maxLength={60} value={name} onChange={e => setName(e.target.value)} placeholder="Grande" /></Field>
          <Field id="variantPrice" label="Écart de prix (€)"><Input id="variantPrice" value={price} onChange={e => setPrice(e.target.value)} placeholder="1,50" /></Field>
          <Button type="submit" variant="outline" className="sm:mt-5" disabled={!name.trim() || create.isPending}>{create.isPending ? <Loader2 className="animate-spin" /> : <Plus />} Ajouter</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
