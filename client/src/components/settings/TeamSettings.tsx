import { useState } from "react";
import { KeyRound, Loader2, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";

/**
 * Comptes de l'équipe : un compte par tablette ou par personne (cuisine, comptoir).
 * Ces comptes gèrent les commandes et le menu, sans accès au paiement ni aux réglages sensibles.
 */
export function TeamSettings() {
  const utils = trpc.useUtils();
  const { data: members = [], isLoading, error } = trpc.team.list.useQuery(undefined, { retry: false });
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const refresh = () => utils.team.list.invalidate();

  const create = trpc.team.create.useMutation({
    onSuccess: () => {
      toast.success("Compte créé");
      setForm({ name: "", email: "", password: "" });
      void refresh();
    },
    onError: failure => toast.error(failure.message),
  });
  const remove = trpc.team.remove.useMutation({
    onSuccess: () => {
      toast.success("Compte supprimé");
      void refresh();
    },
    onError: failure => toast.error(failure.message),
  });
  const resetPassword = trpc.team.resetPassword.useMutation({
    onSuccess: () => toast.success("Mot de passe modifié"),
    onError: failure => toast.error(failure.message),
  });

  if (error) {
    return (
      <Alert>
        <AlertDescription>Seul le responsable du restaurant peut gérer les comptes de l'équipe.</AlertDescription>
      </Alert>
    );
  }

  const askNewPassword = (userId: number, name: string) => {
    const password = window.prompt(`Nouveau mot de passe pour ${name} (8 caractères minimum) :`);
    if (!password) return;
    if (password.length < 8) return void toast.error("8 caractères minimum");
    resetPassword.mutate({ userId, newPassword: password });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Mon équipe</CardTitle>
        <CardDescription className="text-[13px]">
          Créez un compte pour la tablette de la cuisine ou pour vos employés. Ils voient les commandes et le menu,
          mais pas le paiement, les emails ni ces comptes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading ? (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto" />
        ) : (
          <ul className="divide-y rounded-lg border">
            {members.map(member => (
              <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium flex items-center gap-2">
                    {member.name || member.email}
                    {member.isOwner && <Badge variant="secondary">Responsable</Badge>}
                    {member.isYou && <Badge variant="outline">Vous</Badge>}
                  </p>
                  <p className="text-sm text-muted-foreground truncate">{member.email}</p>
                </div>
                {!member.isOwner && !member.isYou && (
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => askNewPassword(member.id, member.name || member.email || "ce compte")}>
                      <KeyRound className="h-4 w-4 mr-1" />
                      Mot de passe
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-red-600"
                      onClick={() => {
                        if (window.confirm(`Supprimer le compte de ${member.name || member.email} ?`)) remove.mutate({ userId: member.id });
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <form
          className="space-y-3 border-t pt-4"
          onSubmit={event => {
            event.preventDefault();
            create.mutate({ name: form.name.trim(), email: form.email.trim(), password: form.password });
          }}
        >
          <p className="text-sm font-medium flex items-center gap-2">
            <UserPlus className="h-4 w-4" />
            Ajouter un compte
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label htmlFor="team-name">Nom</Label>
              <Input id="team-name" required maxLength={80} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Cuisine" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="team-email">Email (identifiant)</Label>
              <Input id="team-email" type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="cuisine@mon-restaurant.fr" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="team-password">Mot de passe</Label>
              <Input id="team-password" type="password" required minLength={8} autoComplete="new-password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="8 caractères minimum" />
            </div>
          </div>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
            Créer le compte
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
