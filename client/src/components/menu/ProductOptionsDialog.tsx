import { toast } from "sonner";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { euro } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import { OPTION_TYPES } from "./OptionsTab";
import type { Product } from "./ProductsTab";

/** Options, sauces et suppléments proposés avec un produit. */
export function ProductOptionsDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const utils = trpc.useUtils();
  const { data: all = [] } = trpc.supplements.list.useQuery();
  const { data: linked } = trpc.supplements.byProduct.useQuery({ productId: product.id });
  const options = {
    onSuccess: () => utils.supplements.byProduct.invalidate({ productId: product.id }),
    onError: (error: { message: string }) => {
      toast.error(error.message);
    },
  };
  const add = trpc.supplements.addToProduct.useMutation(options);
  const remove = trpc.supplements.removeFromProduct.useMutation(options);

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Options de {product.name}</DialogTitle>
          <DialogDescription>Cochez ce que vos clients peuvent choisir avec ce produit. Les changements sont enregistrés aussitôt.</DialogDescription>
        </DialogHeader>
        {all.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Aucune option pour l'instant. <Link href="/manage#options" className="font-medium text-primary hover:underline">Créer des options et des sauces</Link>
          </p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-3">
            {OPTION_TYPES.map(type => (
              <fieldset key={type.value} className="min-w-0">
                <legend className="mb-2 text-[13px] font-semibold">{type.label}</legend>
                {all.filter(item => item.type === type.value).map(item => (
                  <label key={item.id} className="-mx-2 flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] hover:bg-accent">
                    <Checkbox
                      checked={linked?.some(l => l.id === item.id) ?? false}
                      disabled={!linked || add.isPending || remove.isPending}
                      onCheckedChange={checked => (checked ? add : remove).mutate({ productId: product.id, supplementId: item.id })}
                    />
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    {item.price > 0 && <span className="tabular-nums text-muted-foreground">+ {euro(item.price)}</span>}
                  </label>
                ))}
                {!all.some(item => item.type === type.value) && <p className="text-[13px] text-muted-foreground">Aucun choix créé</p>}
              </fieldset>
            ))}
          </div>
        )}
        <DialogFooter><Button onClick={onClose}>Terminé</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
