import { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { euro } from "@/lib/format";
import { trpc } from "@/lib/trpc";

const EMPTY = { code: "", kind: "percentage" as "percentage" | "discount", amount: "", minOrder: "", usageLimit: "", validUntil: "", description: "" };

/** Codes promo du restaurant : création, activation, suivi des utilisations. */
export function PromoCodesManager() {
  const utils = trpc.useUtils();
  const { data: codes = [], isLoading } = trpc.promoCodes.list.useQuery();
  const [form, setForm] = useState(EMPTY);
  const refresh = () => utils.promoCodes.list.invalidate();
  const onError = (failure: { message: string }) => toast.error(failure.message);

  const create = trpc.promoCodes.create.useMutation({
    onSuccess: () => {
      toast.success("Code promo créé");
      setForm(EMPTY);
      void refresh();
    },
    onError,
  });
  const update = trpc.promoCodes.update.useMutation({ onSuccess: () => void refresh(), onError });
  const remove = trpc.promoCodes.delete.useMutation({
    onSuccess: () => {
      toast.success("Code promo supprimé");
      void refresh();
    },
    onError,
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const amount = parseFloat(form.amount.replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) return void toast.error("Indiquez la valeur de la remise");
    if (form.kind === "percentage" && amount > 100) return void toast.error("Un pourcentage ne peut pas dépasser 100");
    const minOrder = parseFloat(form.minOrder.replace(",", "."));
    const usageLimit = parseInt(form.usageLimit, 10);

    create.mutate({
      code: form.code.trim(),
      description: form.description.trim() || undefined,
      type: form.kind,
      // Pourcentage tel quel, montant converti en centimes
      value: form.kind === "percentage" ? Math.round(amount) : Math.round(amount * 100),
      minOrderAmount: Number.isFinite(minOrder) ? Math.round(minOrder * 100) : 0,
      usageLimit: Number.isInteger(usageLimit) && usageLimit > 0 ? usageLimit : undefined,
      usagePerCustomer: 1,
      validFrom: new Date(),
      validUntil: form.validUntil ? new Date(`${form.validUntil}T23:59:59`) : undefined,
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Codes promo</CardTitle>
        <CardDescription className="text-[13px]">
          Offrez une remise à vos clients : ils saisissent le code au moment de commander (un email est demandé, une utilisation par client).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading ? (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto" />
        ) : codes.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-2">Aucun code promo pour l'instant.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {codes.map(code => {
              const expired = code.validUntil && new Date(code.validUntil) < new Date();
              const exhausted = code.usageLimit !== null && code.usedCount >= code.usageLimit;
              return (
                <li key={code.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="font-mono font-bold flex flex-wrap items-center gap-2">
                      {code.code}
                      <Badge variant="secondary">{code.type === "percentage" ? `-${code.value} %` : `-${euro(code.value)}`}</Badge>
                      {expired && <Badge variant="outline">Expiré</Badge>}
                      {exhausted && <Badge variant="outline">Épuisé</Badge>}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Utilisé {code.usedCount} fois{code.usageLimit ? ` sur ${code.usageLimit}` : ""}
                      {code.minOrderAmount > 0 ? ` · dès ${euro(code.minOrderAmount)}` : ""}
                      {code.validUntil ? ` · jusqu'au ${new Date(code.validUntil).toLocaleDateString("fr-FR")}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Switch checked={code.isActive} onCheckedChange={isActive => update.mutate({ id: code.id, isActive })} aria-label="Activer le code" />
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-red-600"
                      onClick={() => {
                        if (window.confirm(`Supprimer le code ${code.code} ?`)) remove.mutate({ id: code.id });
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <form className="space-y-3 border-t pt-4" onSubmit={submit}>
          <p className="text-sm font-medium flex items-center gap-2">
            <Plus className="h-4 w-4" />
            Nouveau code
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label htmlFor="promo-code">Code</Label>
              <Input id="promo-code" required minLength={3} maxLength={20} value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") })} placeholder="BIENVENUE10" className="font-mono" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="promo-kind">Type de remise</Label>
              <select id="promo-kind" value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value as "percentage" | "discount" })} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
                <option value="percentage">Pourcentage (%)</option>
                <option value="discount">Montant fixe (€)</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="promo-amount">{form.kind === "percentage" ? "Remise en %" : "Remise en €"}</Label>
              <Input id="promo-amount" required inputMode="decimal" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} placeholder={form.kind === "percentage" ? "10" : "5"} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="promo-min">Commande minimum en € (facultatif)</Label>
              <Input id="promo-min" inputMode="decimal" value={form.minOrder} onChange={e => setForm({ ...form, minOrder: e.target.value })} placeholder="15" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="promo-limit">Nombre d'utilisations max (facultatif)</Label>
              <Input id="promo-limit" inputMode="numeric" value={form.usageLimit} onChange={e => setForm({ ...form, usageLimit: e.target.value })} placeholder="100" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="promo-until">Valable jusqu'au (facultatif)</Label>
              <Input id="promo-until" type="date" value={form.validUntil} onChange={e => setForm({ ...form, validUntil: e.target.value })} />
            </div>
          </div>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
            Créer le code
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
