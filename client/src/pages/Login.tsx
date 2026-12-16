import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);

  const login = trpc.auth.login.useMutation({
    onSuccess: data => {
      if (data.requires2FA) setNeedsCode(true);
      // Rechargement complet : toute l'application repart avec la nouvelle session
      else window.location.replace("/dashboard");
    },
    onError: error => {
      toast.error(error.message || "Connexion impossible");
      setCode("");
    },
  });
  const busy = login.isPending || (login.isSuccess && !login.data.requires2FA);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    login.mutate({ email, password, twoFactorCode: needsCode ? code : undefined });
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-panel p-4">
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-xs sm:p-8">
        <img src="/logo.png" alt="SnackFlow" className="mx-auto h-16" />
        <h1 className="mt-5 text-center text-lg font-semibold tracking-tight">{needsCode ? "Double authentification" : "Espace restaurateur"}</h1>
        <p className="mt-1 text-center text-[13px] text-muted-foreground">{needsCode ? "Saisissez le code à 6 chiffres de votre application" : "Connectez-vous pour gérer vos commandes"}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {needsCode ? (
            <Field id="code" label="Code">
              <Input id="code" required autoFocus inputMode="numeric" autoComplete="one-time-code" minLength={6} maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} disabled={busy} className="text-center text-lg tracking-[0.4em]" />
            </Field>
          ) : (
            <>
              <Field id="email" label="Email"><Input id="email" type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} disabled={busy} /></Field>
              <Field id="password" label="Mot de passe"><Input id="password" type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} disabled={busy} /></Field>
            </>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            {needsCode ? "Valider le code" : "Se connecter"}
          </Button>
        </form>
      </div>
    </main>
  );
}
