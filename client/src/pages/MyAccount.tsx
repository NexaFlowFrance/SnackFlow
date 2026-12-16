import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { Field } from "@/components/Field";
import { Page, PageHeader, PageLoader, PanelCard } from "@/components/panel";
import { TwoFactorSettings } from "@/components/TwoFactorSettings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";

const onError = (error: { message: string }) => {
  toast.error(error.message);
};

export default function MyAccount() {
  const { user } = useAuth({ redirectOnUnauthenticated: true, redirectPath: "/login" });
  if (!user) return <PageLoader />;

  return (
    <Page className="max-w-[820px]">
      <PageHeader title="Mon compte" description={user.name || undefined} />
      <EmailCard current={user.email ?? ""} />
      <PasswordCard />
      <TwoFactorSettings />
    </Page>
  );
}

function EmailCard({ current }: { current: string }) {
  const utils = trpc.useUtils();
  const [email, setEmail] = useState(current);
  const update = trpc.users.updateEmail.useMutation({
    onSuccess: () => {
      utils.auth.invalidate();
      toast.success("Email mis à jour");
    },
    onError,
  });
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    update.mutate({ email: email.trim() });
  };

  return (
    <PanelCard title="Adresse email" description="Elle sert à vous connecter">
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
        <Input type="email" required aria-label="Adresse email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        <Button type="submit" disabled={update.isPending || email.trim() === current}>{update.isPending && <Loader2 className="animate-spin" />} Mettre à jour</Button>
      </form>
    </PanelCard>
  );
}

const EMPTY = { current: "", next: "", confirm: "" };

function PasswordCard() {
  const [form, setForm] = useState(EMPTY);
  const update = trpc.users.updatePassword.useMutation({
    onSuccess: () => {
      toast.success("Mot de passe changé");
      setForm(EMPTY);
    },
    onError,
  });
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (form.next !== form.confirm) return void toast.error("Les deux mots de passe ne correspondent pas");
    update.mutate({ currentPassword: form.current, newPassword: form.next });
  };
  const field = (key: keyof typeof EMPTY, autoComplete: string) => ({
    id: `password-${key}`,
    type: "password",
    required: true,
    autoComplete,
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value }),
  });

  return (
    <PanelCard title="Mot de passe">
      <form onSubmit={submit} className="space-y-4">
        <Field id="password-current" label="Mot de passe actuel"><Input {...field("current", "current-password")} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="password-next" label="Nouveau mot de passe" hint="8 caractères minimum"><Input {...field("next", "new-password")} minLength={8} /></Field>
          <Field id="password-confirm" label="Confirmation"><Input {...field("confirm", "new-password")} minLength={8} /></Field>
        </div>
        <Button type="submit" disabled={update.isPending}>{update.isPending && <Loader2 className="animate-spin" />} Changer le mot de passe</Button>
      </form>
    </PanelCard>
  );
}
