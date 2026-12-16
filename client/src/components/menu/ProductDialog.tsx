import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { EuroInput, Field, NumberInput, SwitchField } from "@/components/Field";
import { ImageUpload } from "@/components/ImageUpload";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import type { Category, Product } from "./ProductsTab";

export function ProductDialog({ product, categories, categoryId, onClose }: { product?: Product; categories: Category[]; categoryId?: number; onClose: () => void }) {
  const utils = trpc.useUtils();
  const [form, setForm] = useState({
    name: product?.name ?? "",
    description: product?.description ?? "",
    price: product?.price ?? 0,
    categoryId: product?.categoryId ?? categoryId ?? categories[0]?.id ?? 0,
    imageUrl: product?.imageUrl ?? "",
    isAvailable: product?.isAvailable ?? true,
    maxOptions: product?.maxOptions ?? 0,
    maxSauces: product?.maxSauces ?? 0,
    maxSupplements: product?.maxSupplements ?? 0,
  });
  const set = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }));
  const options = {
    onSuccess: () => {
      utils.products.listAll.invalidate();
      toast.success(product ? "Produit enregistré" : "Produit ajouté");
      onClose();
    },
    onError: (error: { message: string }) => {
      toast.error(error.message);
    },
  };
  const create = trpc.products.create.useMutation(options);
  const update = trpc.products.update.useMutation(options);
  const pending = create.isPending || update.isPending;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const data = { ...form, name: form.name.trim(), description: form.description.trim() };
    if (product) update.mutate({ id: product.id, ...data });
    else create.mutate(data);
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>{product ? "Modifier le produit" : "Nouveau produit"}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="productName" label="Nom" className="sm:col-span-2"><Input id="productName" required value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Kebab poulet" /></Field>
            <Field id="productDescription" label="Description" className="sm:col-span-2"><Textarea id="productDescription" rows={2} value={form.description} onChange={e => set({ description: e.target.value })} placeholder="Poulet mariné, crudités, sauce au choix" /></Field>
            <Field id="productPrice" label="Prix"><EuroInput id="productPrice" value={form.price} onChange={price => set({ price })} /></Field>
            <Field id="productCategory" label="Catégorie">
              <Select value={String(form.categoryId)} onValueChange={value => set({ categoryId: Number(value) })}>
                <SelectTrigger id="productCategory" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{categories.map(category => <SelectItem key={category.id} value={String(category.id)}>{category.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </div>
          <ImageUpload imageUrl={form.imageUrl} onImageUrlChange={imageUrl => set({ imageUrl })} />
          <div className="space-y-3 border-t pt-4">
            <p className="text-sm font-medium">Choix maximum du client <span className="font-normal text-muted-foreground">(0 : sans limite)</span></p>
            <div className="grid grid-cols-3 gap-3">
              <Field id="maxOptions" label="Options"><NumberInput id="maxOptions" value={form.maxOptions} onChange={maxOptions => set({ maxOptions })} /></Field>
              <Field id="maxSauces" label="Sauces"><NumberInput id="maxSauces" value={form.maxSauces} onChange={maxSauces => set({ maxSauces })} /></Field>
              <Field id="maxSupplements" label="Suppléments"><NumberInput id="maxSupplements" value={form.maxSupplements} onChange={maxSupplements => set({ maxSupplements })} /></Field>
            </div>
          </div>
          <SwitchField className="border-t pt-4" label="Disponible à la vente" checked={form.isAvailable} onChange={isAvailable => set({ isAvailable })} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={pending || !form.name.trim()}>{pending && <Loader2 className="animate-spin" />} Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
