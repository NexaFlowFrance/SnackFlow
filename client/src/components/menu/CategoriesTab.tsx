import { useState } from "react";
import { ArrowDown, ArrowUp, FolderTree, GripVertical, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/Field";
import { EmptyState, PageHeader, PageLoader, PanelCard } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { dropLine, move, useDragList } from "@/hooks/useDragList";
import { plural } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import type { Category } from "./ProductsTab";

export function CategoriesTab() {
  const utils = trpc.useUtils();
  const { data: categories } = trpc.categories.listAll.useQuery();
  const { data: products = [] } = trpc.products.listAll.useQuery();
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const refresh = () => utils.categories.listAll.invalidate();
  const onError = (error: { message: string }) => {
    toast.error(error.message);
  };
  const reorder = trpc.categories.reorder.useMutation({ onSuccess: refresh, onError });
  const remove = trpc.categories.delete.useMutation({
    onSuccess: () => {
      refresh();
      toast.success("Catégorie supprimée");
    },
    onError,
  });
  const list = categories ?? [];
  const saveOrder = (next: Category[]) => reorder.mutate({ items: next.map((category, displayOrder) => ({ id: category.id, displayOrder })) });
  const dragProps = useDragList(list, saveOrder);

  if (!categories) return <PageLoader />;

  return (
    <>
      <PageHeader title="Catégories" description="Dans l'ordre où vos clients les voient. Glissez une ligne pour la déplacer.">
        <Button onClick={() => setEditing("new")}><Plus /> Nouvelle catégorie</Button>
      </PageHeader>
      <PanelCard bodyClassName="p-0">
        {list.length === 0 ? (
          <EmptyState icon={FolderTree} title="Aucune catégorie">Créez-en une pour commencer votre carte : Burgers, Boissons, Desserts…</EmptyState>
        ) : (
          <ul className="divide-y">
            {list.map((category, index) => {
              const count = products.filter(product => product.categoryId === category.id).length;
              return (
                <li key={category.id} {...dragProps(index)} className={cn("flex items-center gap-3 px-3 py-3 first:rounded-t-xl last:rounded-b-xl hover:bg-slate-50 sm:px-5", dropLine)}>
                  <GripVertical className="hidden size-4 shrink-0 cursor-grab text-slate-400 sm:block" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{category.name}</p>
                    <p className="truncate text-[13px] text-muted-foreground">{plural(count, "produit")}{category.description && ` · ${category.description}`}</p>
                  </div>
                  <div className="flex shrink-0">
                    <Button variant="ghost" size="icon" disabled={index === 0 || reorder.isPending} onClick={() => saveOrder(move(list, index, index - 1))} aria-label={`Monter ${category.name}`}><ArrowUp /></Button>
                    <Button variant="ghost" size="icon" disabled={index === list.length - 1 || reorder.isPending} onClick={() => saveOrder(move(list, index, index + 1))} aria-label={`Descendre ${category.name}`}><ArrowDown /></Button>
                    <Button variant="ghost" size="icon" onClick={() => setEditing(category)} aria-label={`Modifier ${category.name}`}><Pencil /></Button>
                    <Button variant="ghost" size="icon" disabled={remove.isPending} onClick={() => window.confirm(`Supprimer la catégorie « ${category.name} » ?`) && remove.mutate({ id: category.id })} aria-label={`Supprimer ${category.name}`}><Trash2 /></Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </PanelCard>
      {editing && <CategoryDialog category={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function CategoryDialog({ category, onClose }: { category: Category | null; onClose: () => void }) {
  const utils = trpc.useUtils();
  const [name, setName] = useState(category?.name ?? "");
  const [description, setDescription] = useState(category?.description ?? "");
  const options = {
    onSuccess: () => {
      utils.categories.listAll.invalidate();
      toast.success("Catégorie enregistrée");
      onClose();
    },
    onError: (error: { message: string }) => {
      toast.error(error.message);
    },
  };
  const create = trpc.categories.create.useMutation(options);
  const update = trpc.categories.update.useMutation(options);
  const pending = create.isPending || update.isPending;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const data = { name: name.trim(), description: description.trim() };
    if (category) update.mutate({ id: category.id, ...data });
    else create.mutate({ ...data, displayOrder: utils.categories.listAll.getData()?.length ?? 0 });
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{category ? "Modifier la catégorie" : "Nouvelle catégorie"}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Field id="categoryName" label="Nom"><Input id="categoryName" required value={name} onChange={e => setName(e.target.value)} placeholder="Burgers" /></Field>
          <Field id="categoryDescription" label="Description (facultatif)"><Textarea id="categoryDescription" rows={2} value={description} onChange={e => setDescription(e.target.value)} /></Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={pending || !name.trim()}>{pending && <Loader2 className="animate-spin" />} Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
