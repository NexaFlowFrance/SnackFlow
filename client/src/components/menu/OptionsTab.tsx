import { useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EuroInput, Field, SwitchField } from "@/components/Field";
import { PageHeader, PageLoader, PanelCard } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { euro } from "@/lib/format";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { cn } from "@/lib/utils";

type Option = RouterOutputs["supplements"]["list"][number];
export const OPTION_TYPES = [
  { value: "option", label: "Options", one: "option", example: "Salade, tomate, oignons" },
  { value: "sauce", label: "Sauces", one: "sauce", example: "Blanche, harissa, algérienne" },
  { value: "supplement", label: "Suppléments", one: "supplément", example: "Fromage, bacon, frites" },
] as const;
type OptionType = (typeof OPTION_TYPES)[number];

export function OptionsTab() {
  const utils = trpc.useUtils();
  const { data: items } = trpc.supplements.list.useQuery();
  const [dialog, setDialog] = useState<{ type: OptionType; item?: Option } | null>(null);
  const refresh = () => utils.supplements.invalidate();
  const onError = (error: { message: string }) => {
    toast.error(error.message);
  };
  const update = trpc.supplements.update.useMutation({ onSuccess: refresh, onError });
  const remove = trpc.supplements.delete.useMutation({
    onSuccess: () => {
      refresh();
      toast.success("Supprimé de votre carte");
    },
    onError,
  });

  if (!items) return <PageLoader />;

  return (
    <>
      <PageHeader title="Options et sauces" description="Créez-les ici une fois, puis cochez-les sur chaque produit concerné." />
      <div className="grid items-start gap-4 xl:grid-cols-3">
        {OPTION_TYPES.map(type => {
          const list = items.filter(item => item.type === type.value);
          return (
            <PanelCard
              key={type.value}
              title={type.label}
              description={type.example}
              action={<Button size="sm" variant="outline" onClick={() => setDialog({ type })}><Plus /> Ajouter</Button>}
              bodyClassName="p-0 pt-4"
            >
              {list.length === 0 ? (
                <p className="border-t px-5 py-8 text-center text-[13px] text-muted-foreground">Rien pour l'instant</p>
              ) : (
                <ul className="divide-y border-t">
                  {list.map(item => (
                    <li key={item.id} className="flex items-center gap-2 py-2 pl-5 pr-3">
                      <span className={cn("min-w-0 flex-1 truncate text-sm font-medium", !item.isAvailable && "text-muted-foreground line-through")}>{item.name}</span>
                      <span className="text-[13px] tabular-nums text-muted-foreground">{item.price > 0 ? `+ ${euro(item.price)}` : "Gratuit"}</span>
                      <Switch className="ml-2" checked={item.isAvailable} onCheckedChange={isAvailable => update.mutate({ id: item.id, isAvailable })} aria-label={`${item.name} disponible`} />
                      <Button variant="ghost" size="icon" onClick={() => setDialog({ type, item })} aria-label={`Modifier ${item.name}`}><Pencil /></Button>
                      <Button variant="ghost" size="icon" disabled={remove.isPending} onClick={() => window.confirm(`Supprimer « ${item.name} » ?`) && remove.mutate({ id: item.id })} aria-label={`Supprimer ${item.name}`}><Trash2 /></Button>
                    </li>
                  ))}
                </ul>
              )}
            </PanelCard>
          );
        })}
      </div>
      {dialog && <OptionDialog {...dialog} onClose={() => setDialog(null)} />}
    </>
  );
}

function OptionDialog({ type, item, onClose }: { type: OptionType; item?: Option; onClose: () => void }) {
  const utils = trpc.useUtils();
  const [name, setName] = useState(item?.name ?? "");
  const [price, setPrice] = useState(item?.price ?? 0);
  const [isAvailable, setIsAvailable] = useState(item?.isAvailable ?? true);
  const options = {
    onSuccess: () => {
      utils.supplements.invalidate();
      toast.success("Enregistré");
      onClose();
    },
    onError: (error: { message: string }) => {
      toast.error(error.message);
    },
  };
  const create = trpc.supplements.create.useMutation(options);
  const update = trpc.supplements.update.useMutation(options);
  const pending = create.isPending || update.isPending;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const data = { name: name.trim(), type: type.value, price, isAvailable };
    if (item) update.mutate({ id: item.id, ...data });
    else create.mutate(data);
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{item ? `Modifier « ${item.name} »` : `Ajouter : ${type.one}`}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Field id="optionName" label="Nom"><Input id="optionName" required value={name} onChange={e => setName(e.target.value)} placeholder={type.example.split(",")[0]} /></Field>
          <Field id="optionPrice" label="Prix en plus" hint="0 si c'est gratuit"><EuroInput id="optionPrice" value={price} onChange={setPrice} /></Field>
          <SwitchField label="Disponible" checked={isAvailable} onChange={setIsAvailable} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={pending || !name.trim()}>{pending && <Loader2 className="animate-spin" />} Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
