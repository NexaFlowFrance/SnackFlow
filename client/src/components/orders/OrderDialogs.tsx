import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { euro, hourMinute, toDateTimeInput } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import type { OrderActions, OrderWithItems } from "./useOrderActions";

type Props = { order: OrderWithItems; actions: OrderActions; onClose: () => void };

const REASONS = ["Produit en rupture de stock", "Trop de commandes en cours", "Horaire indisponible", "Adresse hors zone de livraison"];

export function RefuseDialog({ order, actions, onClose }: Props) {
  const [reason, setReason] = useState("");
  const refuse = () =>
    actions.updateStatus.mutate({ id: order.id, status: "refused", refusalReason: reason.trim() || undefined }, { onSuccess: onClose });

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refuser la commande {order.orderNumber}</DialogTitle>
          <DialogDescription>
            {order.paymentStatus === "paid" ? "Le client sera prévenu et remboursé automatiquement." : "Le client sera prévenu."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {REASONS.map(text => (
              <button
                key={text}
                type="button"
                aria-pressed={reason === text}
                onClick={() => setReason(text)}
                className={cn("rounded-md border px-2.5 py-1.5 text-[13px] transition-colors hover:bg-accent", reason === text && "border-primary bg-red-50 text-primary")}
              >
                {text}
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="refusal-reason">Motif transmis au client</Label>
            <Textarea id="refusal-reason" value={reason} maxLength={300} rows={3} onChange={e => setReason(e.target.value)} placeholder="Choisissez un motif ou écrivez le vôtre" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button variant="destructive" onClick={refuse} disabled={actions.updateStatus.isPending}>
            {actions.updateStatus.isPending && <Loader2 className="animate-spin" />}
            Refuser la commande
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PickupTimeDialog({ order, actions, onClose }: Props) {
  const [time, setTime] = useState(() => toDateTimeInput(order.pickupTime));
  const postpone = (minutes: number) => setTime(toDateTimeInput(new Date(new Date(time || order.pickupTime).getTime() + minutes * 60_000)));
  const save = () => actions.updatePickupTime.mutate({ id: order.id, pickupTime: new Date(time) }, { onSuccess: onClose });

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Changer l'heure de {order.orderType === "delivery" ? "livraison" : "retrait"}</DialogTitle>
          <DialogDescription>
            Commande {order.orderNumber}, prévue à {hourMinute(order.pickupTime)}.{order.customerPhone && ` Pensez à prévenir le client au ${order.customerPhone}.`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="pickup-time">Nouvelle heure</Label>
            <Input id="pickup-time" type="datetime-local" value={time} onChange={e => setTime(e.target.value)} />
          </div>
          <div className="flex gap-2">
            {[10, 20, 30].map(minutes => (
              <Button key={minutes} size="sm" variant="outline" onClick={() => postpone(minutes)}>+ {minutes} min</Button>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={save} disabled={!time || actions.updatePickupTime.isPending}>
            {actions.updatePickupTime.isPending && <Loader2 className="animate-spin" />}
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Ruptures de stock : à portée de main pendant le service. */
export function StockDialog({ onClose }: { onClose: () => void }) {
  const utils = trpc.useUtils();
  const [search, setSearch] = useState("");
  const { data: products = [] } = trpc.products.listAll.useQuery();
  const toggle = trpc.products.toggleAvailability.useMutation({
    onSuccess: () => utils.products.listAll.invalidate(),
    onError: error => toast.error(error.message),
  });
  const shown = products
    .filter(product => product.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => Number(a.isAvailable) - Number(b.isAvailable));

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <DialogHeader className="p-5 pb-3">
          <DialogTitle>Ruptures de stock</DialogTitle>
          <DialogDescription>Un produit désactivé disparaît aussitôt de votre page de commande.</DialogDescription>
        </DialogHeader>
        <div className="relative px-5 pb-3">
          <Search className="absolute left-8 top-2.5 size-4 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Chercher un produit" aria-label="Chercher un produit" className="pl-9" />
        </div>
        <ul className="max-h-[50vh] divide-y overflow-y-auto border-t">
          {shown.map(product => (
            <li key={product.id}>
              <label className="flex cursor-pointer items-center gap-3 px-5 py-2.5 text-sm hover:bg-accent">
                <span className={cn("min-w-0 flex-1 truncate", !product.isAvailable && "text-muted-foreground line-through")}>{product.name}</span>
                <span className="text-[13px] tabular-nums text-muted-foreground">{euro(product.price)}</span>
                <Switch checked={product.isAvailable} onCheckedChange={() => toggle.mutate({ id: product.id })} disabled={toggle.isPending} aria-label={`${product.name} disponible`} />
              </label>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
