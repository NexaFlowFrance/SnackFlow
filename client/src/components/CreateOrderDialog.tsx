import { useState } from "react";
import { Loader2, Minus, Plus, Search, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { euro, plural, toDateTimeInput } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import { Field } from "./Field";
import { CustomizeDialog } from "./order/CustomizeDialog";
import { addToCart, cartCount, cartTotal, type CartItem, type MenuProduct } from "./order/types";

/** Commande prise au téléphone ou au comptoir : la carte à gauche, la commande à droite. */
export default function CreateOrderDialog({ onClose }: { onClose: () => void }) {
  const utils = trpc.useUtils();
  const { data: restaurant } = trpc.snacks.current.useQuery();
  const slug = restaurant?.slug ?? "";
  const enabled = { enabled: !!slug };
  const { data: categories = [] } = trpc.categories.listAll.useQuery();
  const { data: products } = trpc.products.listBySnack.useQuery({ snackSlug: slug }, enabled);
  const { data: supplements = [] } = trpc.supplements.available.useQuery({ slug }, enabled);
  const { data: links = [] } = trpc.supplements.links.useQuery({ slug }, enabled);
  const { data: variants = [] } = trpc.variants.listBySnack.useQuery({ snackSlug: slug }, enabled);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [customizing, setCustomizing] = useState<MenuProduct | null>(null);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pickupTime, setPickupTime] = useState(() => toDateTimeInput(new Date(Date.now() + 15 * 60_000)));
  const [notes, setNotes] = useState("");

  const create = trpc.orders.createManual.useMutation({
    onSuccess: order => {
      utils.orders.invalidate();
      utils.statistics.overview.invalidate();
      toast.success(`Commande ${order.orderNumber} créée`);
      onClose();
    },
    onError: error => toast.error(error.message),
  });

  const variantsFor = (productId: number) => variants.filter(v => v.productId === productId);
  const supplementsFor = (productId: number) => supplements.filter(s => links.some(link => link.productId === productId && link.supplementId === s.id));

  const pick = (product: MenuProduct) => {
    if (variantsFor(product.id).length > 0 || supplementsFor(product.id).length > 0) return setCustomizing(product);
    setCart(cart => addToCart(cart, { key: `${product.id}-${Date.now()}`, productId: product.id, name: product.name, unitPrice: product.effectivePrice, quantity: 1, supplements: [] }));
  };
  const changeQuantity = (key: string, delta: number) =>
    setCart(cart => cart.map(item => (item.key === key ? { ...item, quantity: Math.min(50, item.quantity + delta) } : item)).filter(item => item.quantity > 0));

  const query = search.trim().toLowerCase();
  const groups = categories
    .map(category => ({ ...category, products: (products ?? []).filter(p => p.categoryId === category.id && p.name.toLowerCase().includes(query)) }))
    .filter(category => category.products.length > 0);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    create.mutate({
      customerName: name.trim() || undefined,
      customerPhone: phone.trim() || undefined,
      pickupTime: pickupTime ? new Date(pickupTime) : undefined,
      notes: notes.trim() || undefined,
      items: cart.map(item => ({
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
        comment: item.comment,
        supplements: item.supplements.map(s => ({ id: s.id })),
      })),
    });
  };

  return (
    <>
      <Dialog open onOpenChange={open => !open && onClose()}>
        <DialogContent className="block max-h-[92vh] gap-0 overflow-y-auto p-0 sm:max-w-4xl md:grid md:h-[min(720px,90vh)] md:grid-cols-[minmax(0,1fr)_20rem] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden">
          <div className="flex min-h-0 flex-col">
            <header className="space-y-3 p-5 pb-4">
              <div>
                <DialogTitle>Nouvelle commande</DialogTitle>
                <DialogDescription className="mt-1">Prise au téléphone ou au comptoir</DialogDescription>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Chercher un produit" aria-label="Chercher un produit" className="pl-9" />
              </div>
            </header>
            <div className="space-y-5 px-5 pb-5 md:min-h-0 md:flex-1 md:overflow-y-auto">
              {groups.map(category => (
                <section key={category.id}>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{category.name}</h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {category.products.map(product => (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => pick(product)}
                        className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-[13px] font-medium transition-colors hover:border-slate-300 hover:bg-accent"
                      >
                        <span className="min-w-0 truncate">{product.name}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">{euro(product.effectivePrice)}</span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
              {products && groups.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Aucun produit disponible{query && ` pour « ${search.trim()} »`}</p>}
            </div>
          </div>

          <form onSubmit={submit} className="flex min-h-0 flex-col border-t bg-panel md:border-l md:border-t-0">
            <div className="space-y-4 p-5 md:min-h-0 md:flex-1 md:overflow-y-auto">
              <h3 className="flex h-7 items-center gap-2 text-sm font-semibold"><ShoppingCart className="size-4 text-muted-foreground" /> {cart.length > 0 ? plural(cartCount(cart), "article") : "Commande"}</h3>
              {cart.length === 0 ? (
                <p className="rounded-lg border border-dashed bg-card px-4 py-6 text-center text-[13px] text-muted-foreground">Choisissez des produits pour commencer</p>
              ) : (
                <ul className="divide-y rounded-lg border bg-card text-[13px]">
                  {cart.map(item => (
                    <li key={item.key} className="p-3">
                      <p className="font-medium">{item.name}</p>
                      {(item.supplements.length > 0 || item.comment) && <p className="text-xs text-muted-foreground">{[...item.supplements.map(s => s.name), item.comment].filter(Boolean).join(", ")}</p>}
                      <div className="mt-2 flex items-center gap-2">
                        <Button type="button" variant="outline" size="icon" className="size-7" aria-label={`Retirer un ${item.name}`} onClick={() => changeQuantity(item.key, -1)}><Minus className="size-3.5" /></Button>
                        <span className="w-5 text-center font-semibold tabular-nums">{item.quantity}</span>
                        <Button type="button" variant="outline" size="icon" className="size-7" aria-label={`Ajouter un ${item.name}`} onClick={() => changeQuantity(item.key, 1)}><Plus className="size-3.5" /></Button>
                        <span className="ml-auto font-medium tabular-nums">{euro(item.unitPrice * item.quantity)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <Field id="manual-name" label="Client"><Input id="manual-name" value={name} maxLength={80} onChange={e => setName(e.target.value)} placeholder="Client comptoir" className="bg-card" /></Field>
              <Field id="manual-phone" label="Téléphone"><Input id="manual-phone" type="tel" value={phone} maxLength={30} onChange={e => setPhone(e.target.value)} placeholder="06 12 34 56 78" className="bg-card" /></Field>
              <Field id="manual-pickup" label="Heure de retrait"><Input id="manual-pickup" type="datetime-local" value={pickupTime} onChange={e => setPickupTime(e.target.value)} className="bg-card" /></Field>
              <Field id="manual-notes" label="Note pour la cuisine"><Input id="manual-notes" value={notes} maxLength={500} onChange={e => setNotes(e.target.value)} placeholder="Sans oignons, à couper en deux…" className="bg-card" /></Field>
            </div>
            <footer className="space-y-3 border-t bg-card p-5">
              <p className="flex items-baseline justify-between text-sm">Total <span className="text-lg font-semibold tabular-nums">{euro(cartTotal(cart))}</span></p>
              <Button type="submit" className="w-full" disabled={cart.length === 0 || create.isPending}>
                {create.isPending && <Loader2 className="animate-spin" />} Créer la commande
              </Button>
            </footer>
          </form>
        </DialogContent>
      </Dialog>

      {customizing && (
        <CustomizeDialog
          product={customizing}
          variants={variantsFor(customizing.id)}
          supplements={supplementsFor(customizing.id)}
          themeColor="#dc343c"
          onClose={() => setCustomizing(null)}
          onAdd={item => {
            setCart(cart => addToCart(cart, item));
            setCustomizing(null);
          }}
        />
      )}
    </>
  );
}
