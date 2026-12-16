import { useState } from "react";
import { Euro, Gift, Loader2, Pencil, Percent, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EuroInput, Field, NumberInput, SwitchField } from "@/components/Field";
import { EmptyState, IconTile, PageLoader, PanelCard, Pill } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { euro } from "@/lib/format";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { SaveButton } from "./useSaveRestaurant";

type Program = RouterOutputs["loyalty"]["getProgram"];
type Reward = RouterOutputs["loyalty"]["getRewards"][number];

const KINDS = {
  discount: { label: "Remise en euros", icon: Euro },
  percentage: { label: "Remise en pourcentage", icon: Percent },
  free_product: { label: "Produit offert", icon: ShoppingBag },
} as const;
type Kind = keyof typeof KINDS;

export function LoyaltySettings() {
  const { data: program, isLoading } = trpc.loyalty.getProgram.useQuery();
  if (isLoading) return <PageLoader />;
  return <LoyaltyForm program={program} />;
}

function LoyaltyForm({ program }: { program: Program | undefined }) {
  const utils = trpc.useUtils();
  const [form, setForm] = useState({
    enabled: program?.enabled ?? false,
    name: program?.name || "Programme de fidélité",
    description: program?.description ?? "",
    pointsPerEuro: program?.pointsPerEuro ?? 10,
    welcomePoints: program?.welcomePoints ?? 50,
    minOrderAmount: program?.minOrderAmount ?? 0,
  });
  const set = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }));
  const save = trpc.loyalty.updateProgram.useMutation({
    onSuccess: () => {
      utils.loyalty.invalidate();
      toast.success("Programme de fidélité enregistré");
    },
    onError: error => toast.error(error.message),
  });

  return (
    <div className="space-y-4">
      <PanelCard>
        <SwitchField
          label="Programme de fidélité"
          hint="Vos clients gagnent des points à chaque commande avec leur email, sans créer de compte"
          checked={form.enabled}
          onChange={enabled => {
            set({ enabled });
            save.mutate({ ...form, enabled });
          }}
        />
      </PanelCard>

      {form.enabled && (
        <>
          <PanelCard title="Règles">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field id="pointsPerEuro" label="Points par euro dépensé"><NumberInput id="pointsPerEuro" min={1} max={100} value={form.pointsPerEuro} onChange={pointsPerEuro => set({ pointsPerEuro })} /></Field>
              <Field id="welcomePoints" label="Points de bienvenue"><NumberInput id="welcomePoints" min={0} value={form.welcomePoints} onChange={welcomePoints => set({ welcomePoints })} /></Field>
              <Field id="minOrderAmount" label="Commande minimum"><EuroInput id="minOrderAmount" value={form.minOrderAmount} onChange={minOrderAmount => set({ minOrderAmount })} /></Field>
              <Field id="loyaltyName" label="Nom du programme" className="sm:col-span-3"><Input id="loyaltyName" value={form.name} onChange={e => set({ name: e.target.value })} /></Field>
              <Field id="loyaltyDescription" label="Description" className="sm:col-span-3"><Textarea id="loyaltyDescription" rows={2} value={form.description} onChange={e => set({ description: e.target.value })} placeholder="Cumulez des points à chaque commande et gagnez des récompenses" /></Field>
            </div>
            <div className="mt-4"><SaveButton pending={save.isPending} disabled={!form.name.trim()} onClick={() => save.mutate(form)} /></div>
          </PanelCard>
          <Rewards />
        </>
      )}
    </div>
  );
}

function Rewards() {
  const utils = trpc.useUtils();
  const { data: rewards = [] } = trpc.loyalty.getRewards.useQuery();
  const [editing, setEditing] = useState<Reward | "new" | null>(null);
  const remove = trpc.loyalty.deleteReward.useMutation({
    onSuccess: () => {
      utils.loyalty.getRewards.invalidate();
      toast.success("Récompense supprimée");
    },
    onError: error => toast.error(error.message),
  });

  return (
    <PanelCard
      title="Récompenses"
      description="Ce que vos clients obtiennent en échange de leurs points"
      action={<Button size="sm" variant="outline" onClick={() => setEditing("new")}><Plus /> Ajouter</Button>}
      bodyClassName="p-0 pt-4"
    >
      {rewards.length === 0 ? (
        <EmptyState icon={Gift} title="Aucune récompense">Ajoutez-en une pour que vos clients puissent utiliser leurs points.</EmptyState>
      ) : (
        <ul className="divide-y border-t">
          {rewards.map(reward => {
            const kind = KINDS[reward.type as Kind] ?? KINDS.discount;
            return (
              <li key={reward.id} className="flex items-center gap-3 px-5 py-3">
                <IconTile icon={kind.icon} className="bg-red-50 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium"><span className="truncate">{reward.name}</span>{!reward.isActive && <Pill>Inactive</Pill>}</p>
                  <p className="truncate text-[13px] text-muted-foreground">
                    {kind.label} · {reward.type === "percentage" ? `${reward.value} %` : euro(reward.value)}
                  </p>
                </div>
                <span className="text-[13px] font-semibold tabular-nums">{reward.pointsCost.toLocaleString("fr-FR")} points</span>
                <Button variant="ghost" size="icon" onClick={() => setEditing(reward)} aria-label={`Modifier ${reward.name}`}><Pencil /></Button>
                <Button variant="ghost" size="icon" disabled={remove.isPending} onClick={() => window.confirm(`Supprimer « ${reward.name} » ?`) && remove.mutate({ id: reward.id })} aria-label={`Supprimer ${reward.name}`}><Trash2 /></Button>
              </li>
            );
          })}
        </ul>
      )}
      {editing && <RewardDialog reward={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </PanelCard>
  );
}

function RewardDialog({ reward, onClose }: { reward: Reward | null; onClose: () => void }) {
  const utils = trpc.useUtils();
  const [form, setForm] = useState({
    name: reward?.name ?? "",
    description: reward?.description ?? "",
    pointsCost: reward?.pointsCost ?? 100,
    type: (reward?.type ?? "discount") as Kind,
    value: reward?.value ?? 100,
    isActive: reward?.isActive ?? true,
  });
  const set = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }));
  const options = {
    onSuccess: () => {
      utils.loyalty.getRewards.invalidate();
      toast.success("Récompense enregistrée");
      onClose();
    },
    onError: (error: { message: string }) => {
      toast.error(error.message);
    },
  };
  const create = trpc.loyalty.createReward.useMutation(options);
  const update = trpc.loyalty.updateReward.useMutation(options);
  const pending = create.isPending || update.isPending;

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{reward ? "Modifier la récompense" : "Nouvelle récompense"}</DialogTitle></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="rewardName" label="Nom" className="sm:col-span-2"><Input id="rewardName" value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Boisson offerte" /></Field>
          <Field id="rewardType" label="Type">
            {/* 5 € et 5 % ne se saisissent pas dans la même unité : on repart d'une valeur simple */}
            <Select value={form.type} onValueChange={type => set({ type: type as Kind, value: type === "percentage" ? 10 : 100 })}>
              <SelectTrigger id="rewardType" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(KINDS).map(([value, kind]) => <SelectItem key={value} value={value}>{kind.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field id="rewardValue" label={form.type === "percentage" ? "Remise (%)" : form.type === "free_product" ? "Valeur du produit" : "Montant de la remise"}>
            {form.type === "percentage"
              ? <NumberInput key="percent" id="rewardValue" min={1} max={100} value={form.value} onChange={value => set({ value })} />
              : <EuroInput key={form.type} id="rewardValue" value={form.value} onChange={value => set({ value })} />}
          </Field>
          <Field id="rewardPoints" label="Coût en points"><NumberInput id="rewardPoints" min={1} value={form.pointsCost} onChange={pointsCost => set({ pointsCost })} /></Field>
          <Field id="rewardDescription" label="Description (facultatif)" className="sm:col-span-2"><Textarea id="rewardDescription" rows={2} value={form.description} onChange={e => set({ description: e.target.value })} /></Field>
          <SwitchField className="sm:col-span-2" label="Récompense active" checked={form.isActive} onChange={isActive => set({ isActive })} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button disabled={pending || !form.name.trim()} onClick={() => (reward ? update.mutate({ id: reward.id, ...form }) : create.mutate(form))}>
            {pending && <Loader2 className="animate-spin" />} Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
