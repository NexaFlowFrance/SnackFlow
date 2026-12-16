import { useState } from "react";
import { ArrowDown, ArrowUp, FolderTree, GripVertical, ImageIcon, Layers, MoreHorizontal, Pencil, Plus, Search, SlidersHorizontal, Star, Tag, Trash2, Upload, UtensilsCrossed } from "lucide-react";
import { toast } from "sonner";
import { Link } from "wouter";
import { EmptyState, PageHeader, PageLoader, PanelCard, Pill } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { dropLine, move, useDragList } from "@/hooks/useDragList";
import { euro, plural } from "@/lib/format";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { ProductDialog } from "./ProductDialog";
import { ProductOptionsDialog } from "./ProductOptionsDialog";
import { PromoDialog } from "./PromoDialog";
import { VariantsDialog } from "./VariantsDialog";

export type Product = RouterOutputs["products"]["listAll"][number];
export type Category = RouterOutputs["categories"]["listAll"][number];
type Open = { type: "edit" | "options" | "variants" | "promo"; product: Product } | { type: "create"; categoryId?: number };

export function ProductsTab() {
  const { data: products } = trpc.products.listAll.useQuery();
  const { data: categories } = trpc.categories.listAll.useQuery();
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<Open | null>(null);
  const close = () => setDialog(null);

  if (!products || !categories) return <PageLoader />;

  const query = search.trim().toLowerCase();
  const matches = (product: Product) => !query || product.name.toLowerCase().includes(query);
  const unavailable = products.filter(product => !product.isAvailable).length;

  return (
    <>
      <PageHeader title="Produits" description={`${plural(products.length, "produit")}${unavailable ? `, dont ${unavailable} en rupture` : ""}`}>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Chercher un produit" aria-label="Chercher un produit" className="bg-card pl-9" />
        </div>
        <Button variant="outline" asChild><Link href="/manage#import"><Upload /> Importer</Link></Button>
        <Button onClick={() => setDialog({ type: "create" })} disabled={categories.length === 0}><Plus /> Nouveau produit</Button>
      </PageHeader>

      {categories.length === 0 ? (
        <PanelCard>
          <EmptyState icon={FolderTree} title="Commencez par une catégorie">
            Burgers, boissons, desserts : vos produits sont rangés par catégorie.
            <Button className="mt-3" asChild><Link href="/manage#categories">Créer une catégorie</Link></Button>
          </EmptyState>
        </PanelCard>
      ) : (
        categories.map(category => {
          const list = products.filter(p => p.categoryId === category.id).sort((a, b) => a.displayOrder - b.displayOrder);
          if (query && !list.some(matches)) return null;
          return <CategoryProducts key={category.id} category={category} products={list} matches={matches} sortable={!query} open={setDialog} />;
        })
      )}
      {query && !products.some(matches) && <PanelCard><EmptyState icon={UtensilsCrossed} title="Aucun produit trouvé" /></PanelCard>}

      {dialog?.type === "create" && <ProductDialog categories={categories} categoryId={dialog.categoryId} onClose={close} />}
      {dialog?.type === "edit" && <ProductDialog categories={categories} product={dialog.product} onClose={close} />}
      {dialog?.type === "options" && <ProductOptionsDialog product={dialog.product} onClose={close} />}
      {dialog?.type === "variants" && <VariantsDialog product={dialog.product} onClose={close} />}
      {dialog?.type === "promo" && <PromoDialog product={dialog.product} onClose={close} />}
    </>
  );
}

function CategoryProducts({ category, products, matches, sortable, open }: {
  category: Category;
  products: Product[];
  matches: (product: Product) => boolean;
  sortable: boolean;
  open: (dialog: Open) => void;
}) {
  const utils = trpc.useUtils();
  const { data: variants = [] } = trpc.variants.list.useQuery();
  const refresh = () => utils.products.listAll.invalidate();
  const onError = (error: { message: string }) => {
    toast.error(error.message);
  };
  const reorder = trpc.products.reorder.useMutation({ onSuccess: refresh, onError });
  const toggle = trpc.products.toggleAvailability.useMutation({ onSuccess: refresh, onError });
  const remove = trpc.products.delete.useMutation({
    onSuccess: () => {
      refresh();
      toast.success("Produit supprimé");
    },
    onError,
  });
  const saveOrder = (list: Product[]) => reorder.mutate({ items: list.map((product, displayOrder) => ({ id: product.id, displayOrder })) });
  const dragProps = useDragList(products, saveOrder);

  return (
    <PanelCard
      title={<>{category.name} <span className="ml-1 font-normal text-muted-foreground">{products.length}</span></>}
      action={<Button variant="ghost" size="sm" onClick={() => open({ type: "create", categoryId: category.id })}><Plus /> Ajouter</Button>}
      bodyClassName="p-0 pt-2"
    >
      {products.length === 0 ? (
        <p className="border-t px-5 py-6 text-center text-[13px] text-muted-foreground">Aucun produit dans cette catégorie</p>
      ) : (
        <ul className="divide-y border-t">
          {products.map((product, index) => {
            if (!matches(product)) return null;
            const variantCount = variants.filter(v => v.productId === product.id).length;
            return (
              <li key={product.id} {...(sortable ? dragProps(index) : {})} className={cn("flex items-center gap-3 px-3 py-2.5 last:rounded-b-xl hover:bg-slate-50 sm:px-5", dropLine)}>
                {sortable && <GripVertical className="hidden size-4 shrink-0 cursor-grab text-slate-400 sm:block" aria-hidden />}
                <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary text-slate-400">
                  {product.imageUrl ? <img src={product.imageUrl} alt="" loading="lazy" draggable={false} className="size-full object-cover" /> : <ImageIcon className="size-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <button type="button" onClick={() => open({ type: "edit", product })} className={cn("truncate text-left text-sm font-medium hover:underline", !product.isAvailable && "text-muted-foreground")}>{product.name}</button>
                    {product.isDailySpecial && <Pill icon={Star} className="bg-amber-50 text-amber-800 ring-amber-200">Plat du jour</Pill>}
                    {product.promoPrice != null && <Pill icon={Tag} className="bg-emerald-50 text-emerald-700 ring-emerald-200">Promo {euro(product.promoPrice)}</Pill>}
                    {variantCount > 0 && <Pill icon={Layers} className="hidden sm:inline-flex">{plural(variantCount, "variante")}</Pill>}
                  </div>
                  {product.description && <p className="hidden truncate text-[13px] text-muted-foreground sm:block">{product.description}</p>}
                </div>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{euro(product.price)}</span>
                <label className="flex shrink-0 cursor-pointer items-center gap-2">
                  <span className={cn("hidden w-[4.5rem] text-right text-xs sm:block", product.isAvailable ? "text-muted-foreground" : "font-medium text-red-600")}>{product.isAvailable ? "Disponible" : "Rupture"}</span>
                  <Switch checked={product.isAvailable} onCheckedChange={() => toggle.mutate({ id: product.id })} aria-label={`${product.name} disponible`} />
                </label>
                <Button variant="ghost" size="icon" className="hidden sm:inline-flex" onClick={() => open({ type: "edit", product })} aria-label={`Modifier ${product.name}`}><Pencil /></Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Autres actions sur ${product.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem onClick={() => open({ type: "edit", product })}><Pencil /> Modifier</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => open({ type: "options", product })}><SlidersHorizontal /> Options et sauces</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => open({ type: "variants", product })}><Layers /> Variantes</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => open({ type: "promo", product })}><Tag /> Promotion</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem disabled={index === 0} onClick={() => saveOrder(move(products, index, index - 1))}><ArrowUp /> Monter</DropdownMenuItem>
                    <DropdownMenuItem disabled={index === products.length - 1} onClick={() => saveOrder(move(products, index, index + 1))}><ArrowDown /> Descendre</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => window.confirm(`Supprimer « ${product.name} » ?`) && remove.mutate({ id: product.id })}><Trash2 /> Supprimer</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}
    </PanelCard>
  );
}
