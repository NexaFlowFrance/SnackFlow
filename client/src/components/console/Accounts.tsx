import { useState } from "react";
import { Download, Loader2, Pencil, Plus, ShieldCheck, Trash2, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { Field } from "@/components/Field";
import { EmptyState, IconTile, PageHeader, PageLoader, PanelCard, Pill, tableBody, tableHead } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadCsv } from "@/lib/csv";
import { plural, shortDateTime } from "@/lib/format";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { contains, SearchBox } from "./SearchBox";

type Account = RouterOutputs["support"]["getAllUsers"][number];
const roleLabel = (role: string) => (role === "admin" ? "Administrateur" : "Restaurateur");
const onError = (error: { message: string }) => {
  toast.error(error.message);
};

export function Accounts() {
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const { data: accounts } = trpc.support.getAllUsers.useQuery();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Account | "new" | null>(null);
  const remove = trpc.support.deleteUser.useMutation({
    onSuccess: () => {
      utils.support.invalidate();
      toast.success("Compte supprimé");
    },
    onError,
  });

  if (!accounts) return <PageLoader />;
  const shown = accounts.filter(a => contains(search, a.name, a.email, a.snackName));

  return (
    <>
      <PageHeader title="Utilisateurs" description={plural(accounts.length, "compte")}>
        <SearchBox value={search} onChange={setSearch} label="Chercher un compte" />
        <Button variant="outline" size="icon" aria-label="Exporter en CSV" title="Exporter en CSV" onClick={() => downloadCsv("utilisateurs", ["Nom", "Email", "Rôle", "Restaurant"], shown.map(a => [a.name, a.email, roleLabel(a.role), a.snackName]))}><Download /></Button>
        <Button onClick={() => setEditing("new")}><Plus /> Nouveau compte</Button>
      </PageHeader>
      <PanelCard bodyClassName="p-0">
        {shown.length === 0 ? <EmptyState icon={Users} title="Aucun compte trouvé" /> : (
          <div className="overflow-x-auto rounded-xl">
            <table className="w-full whitespace-nowrap">
              <thead className={tableHead}><tr className="border-b"><th>Compte</th><th>Rôle</th><th>Restaurant</th><th>Dernière connexion</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className={tableBody}>
                {shown.map(account => {
                  const admin = account.role === "admin";
                  return (
                    <tr key={account.id} className="hover:bg-slate-50">
                      <td>
                        <div className="flex items-center gap-3">
                          <IconTile icon={admin ? ShieldCheck : UserRound} className="bg-secondary text-slate-600" />
                          <div><p className="font-medium">{account.name || "Sans nom"}</p><p className="text-xs text-muted-foreground">{account.email}</p></div>
                        </div>
                      </td>
                      <td><Pill className={admin ? "bg-amber-50 text-amber-800 ring-amber-200" : undefined}>{roleLabel(account.role)}</Pill></td>
                      <td>{account.snackName ?? <span className="text-muted-foreground">Aucun</span>}</td>
                      <td className="tabular-nums text-muted-foreground">{account.lastSignedIn ? shortDateTime(account.lastSignedIn) : "Jamais"}</td>
                      <td className="text-right">
                        <Button variant="ghost" size="icon" onClick={() => setEditing(account)} aria-label={`Modifier ${account.name || account.email}`}><Pencil /></Button>
                        {!admin && account.id !== user?.id && (
                          <Button variant="ghost" size="icon" disabled={remove.isPending} onClick={() => window.confirm(`Supprimer le compte de ${account.name || account.email} ?`) && remove.mutate({ userId: account.id })} aria-label={`Supprimer ${account.name || account.email}`}><Trash2 /></Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </PanelCard>
      {editing && <AccountDialog account={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function AccountDialog({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const utils = trpc.useUtils();
  const { data: restaurants = [] } = trpc.support.getAllSnacks.useQuery();
  const [form, setForm] = useState({
    name: account?.name ?? "",
    email: account?.email ?? "",
    password: "",
    role: (account?.role === "admin" ? "admin" : "user") as "user" | "admin",
    snackId: account?.snackId ?? null,
  });
  const set = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }));
  const options = {
    onSuccess: () => {
      utils.support.invalidate();
      toast.success("Compte enregistré");
      onClose();
    },
    onError,
  };
  const create = trpc.support.createUser.useMutation(options);
  const update = trpc.support.updateUser.useMutation(options);
  const pending = create.isPending || update.isPending;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const { password, ...data } = { ...form, name: form.name.trim(), email: form.email.trim() };
    if (account) update.mutate({ userId: account.id, ...data, ...(password && { password }) });
    else create.mutate({ ...data, password });
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{account ? "Modifier le compte" : "Nouveau compte"}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field id="accountName" label="Nom"><Input id="accountName" required value={form.name} onChange={e => set({ name: e.target.value })} /></Field>
          <Field id="accountEmail" label="Email"><Input id="accountEmail" type="email" required value={form.email} onChange={e => set({ email: e.target.value })} /></Field>
          <Field id="accountPassword" label={account ? "Nouveau mot de passe" : "Mot de passe"} hint={account ? "Laissez vide pour garder l'actuel" : "8 caractères minimum"} className="sm:col-span-2">
            <Input id="accountPassword" type="password" autoComplete="new-password" required={!account} minLength={8} value={form.password} onChange={e => set({ password: e.target.value })} />
          </Field>
          <Field id="accountRole" label="Rôle">
            <Select value={form.role} onValueChange={role => set({ role: role as "user" | "admin" })}>
              <SelectTrigger id="accountRole" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="user">Restaurateur</SelectItem><SelectItem value="admin">Administrateur</SelectItem></SelectContent>
            </Select>
          </Field>
          <Field id="accountRestaurant" label="Restaurant">
            <Select value={String(form.snackId ?? "none")} onValueChange={value => set({ snackId: value === "none" ? null : Number(value) })}>
              <SelectTrigger id="accountRestaurant" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Aucun</SelectItem>
                {restaurants.map(r => <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
