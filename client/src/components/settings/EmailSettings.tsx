import { useEffect, useState } from "react";
import { CheckCircle, Loader2, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";

/** Réglages courants des principaux fournisseurs, pour éviter de chercher. */
const PRESETS: Array<{ label: string; host: string; port: number; secure: boolean; hint: string }> = [
  { label: "Gmail", host: "smtp.gmail.com", port: 465, secure: true, hint: "Utilisez un « mot de passe d'application » Google, pas votre mot de passe habituel." },
  { label: "Outlook / Microsoft 365", host: "smtp.office365.com", port: 587, secure: false, hint: "" },
  { label: "OVH", host: "ssl0.ovh.net", port: 465, secure: true, hint: "" },
  { label: "Hostinger", host: "smtp.hostinger.com", port: 465, secure: true, hint: "" },
  { label: "IONOS", host: "smtp.ionos.fr", port: 465, secure: true, hint: "" },
  { label: "Brevo", host: "smtp-relay.brevo.com", port: 587, secure: false, hint: "Identifiant et clé SMTP indiqués dans Brevo → SMTP & API." },
];

const EMPTY = { smtpHost: "", smtpPort: 465, smtpSecure: true, smtpUser: "", smtpPassword: "", fromEmail: "", fromName: "", replyToEmail: "" };

/**
 * Envoi des emails du restaurant (confirmations de commande, messages aux clients).
 * Le restaurateur saisit les paramètres SMTP de sa boîte mail, puis envoie un test.
 */
export function EmailSettings({ restaurantName, restaurantEmail }: { restaurantName: string; restaurantEmail: string }) {
  const utils = trpc.useUtils();
  const { data, isLoading, error } = trpc.emailConfig.get.useQuery(undefined, { retry: false });
  const [form, setForm] = useState(EMPTY);
  const [hint, setHint] = useState("");
  const [testTo, setTestTo] = useState("");

  useEffect(() => {
    if (!data) return;
    const config = data.config;
    setForm({
      smtpHost: config?.smtpHost ?? "",
      smtpPort: config?.smtpPort ?? 465,
      smtpSecure: config?.smtpSecure ?? true,
      smtpUser: config?.smtpUser ?? "",
      smtpPassword: "",
      fromEmail: config?.fromEmail ?? restaurantEmail,
      fromName: config?.fromName ?? restaurantName,
      replyToEmail: config?.replyToEmail ?? "",
    });
    setTestTo(current => current || restaurantEmail);
  }, [data, restaurantEmail, restaurantName]);

  const save = trpc.emailConfig.save.useMutation({
    onSuccess: () => {
      toast.success("Réglages enregistrés. Envoyez un email de test pour vérifier.");
      void utils.emailConfig.get.invalidate();
      void utils.notifications.customersCount.invalidate();
    },
    onError: failure => toast.error(failure.message),
  });
  const test = trpc.emailConfig.test.useMutation({
    onSuccess: result => {
      if (result.success) toast.success("Email de test envoyé : vérifiez votre boîte de réception");
      else toast.error(`L'envoi a échoué : ${result.error}`, { duration: 12000 });
      void utils.emailConfig.get.invalidate();
    },
    onError: failure => toast.error(failure.message),
  });

  if (error) {
    return (
      <Alert>
        <AlertDescription>Seul le responsable du restaurant peut régler l'envoi des emails.</AlertDescription>
      </Alert>
    );
  }
  if (isLoading || !data) return <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto my-8" />;

  const set = (patch: Partial<typeof EMPTY>) => setForm(prev => ({ ...prev, ...patch }));
  const passwordSaved = !!data.config?.passwordConfigured;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Envoi des emails</CardTitle>
        <CardDescription className="text-[13px]">
          Pour que vos clients reçoivent leur confirmation de commande, et vous une alerte à chaque commande, indiquez les paramètres d'envoi de votre boîte mail.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className={`flex items-center gap-3 rounded-lg border p-3 ${data.canSend ? "bg-green-50 border-green-200" : "bg-amber-50 border-amber-200"}`}>
          {data.canSend ? <CheckCircle className="h-5 w-5 text-green-600" /> : <Mail className="h-5 w-5 text-amber-600" />}
          <p className="text-sm font-medium">
            {data.canSend ? "Les emails sont actifs" : "Les emails ne sont pas encore configurés : aucun email n'est envoyé"}
          </p>
        </div>

        <div className="space-y-2">
          <Label>Votre fournisseur de messagerie</Label>
          <div className="flex flex-wrap gap-2 mt-1">
            {PRESETS.map(preset => (
              <Button
                key={preset.label}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  set({ smtpHost: preset.host, smtpPort: preset.port, smtpSecure: preset.secure });
                  setHint(preset.hint);
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>
          {hint && <p className="text-xs text-amber-700 mt-2">{hint}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <Label htmlFor="smtp-host">Serveur d'envoi (SMTP)</Label>
            <Input id="smtp-host" value={form.smtpHost} onChange={e => set({ smtpHost: e.target.value })} placeholder="smtp.exemple.fr" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="smtp-port">Port</Label>
            <Input
              id="smtp-port"
              type="number"
              value={form.smtpPort}
              onChange={e => {
                const port = parseInt(e.target.value, 10) || 0;
                set({ smtpPort: port, smtpSecure: port === 465 });
              }}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="smtp-user">Identifiant (souvent votre adresse email)</Label>
            <Input id="smtp-user" autoComplete="off" value={form.smtpUser} onChange={e => set({ smtpUser: e.target.value })} placeholder="contact@mon-restaurant.fr" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="smtp-password">Mot de passe</Label>
            <Input
              id="smtp-password"
              type="password"
              autoComplete="new-password"
              value={form.smtpPassword}
              onChange={e => set({ smtpPassword: e.target.value })}
              placeholder={passwordSaved ? "•••••••• (déjà enregistré)" : ""}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="from-name">Nom affiché à vos clients</Label>
            <Input id="from-name" value={form.fromName} onChange={e => set({ fromName: e.target.value })} placeholder={restaurantName} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="from-email">Adresse d'envoi</Label>
            <Input id="from-email" type="email" value={form.fromEmail} onChange={e => set({ fromEmail: e.target.value })} placeholder="contact@mon-restaurant.fr" />
          </div>
        </div>

        <Button
          onClick={() =>
            save.mutate({
              smtpHost: form.smtpHost,
              smtpPort: form.smtpPort,
              smtpSecure: form.smtpSecure,
              smtpUser: form.smtpUser,
              smtpPassword: form.smtpPassword || undefined,
              fromEmail: form.fromEmail,
              fromName: form.fromName || restaurantName,
              replyToEmail: form.replyToEmail || undefined,
              isActive: true,
            })
          }
          disabled={save.isPending || !form.smtpHost || !form.smtpUser || !form.fromEmail}
        >
          {save.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
          Enregistrer
        </Button>

        <div className="border-t pt-4">
          <Label htmlFor="test-to">Envoyer un email de test à</Label>
          <div className="flex gap-2 mt-1">
            <Input id="test-to" type="email" value={testTo} onChange={e => setTestTo(e.target.value)} placeholder="vous@exemple.fr" className="flex-1" />
            <Button type="button" variant="outline" onClick={() => test.mutate({ to: testTo.trim() })} disabled={test.isPending || !testTo.trim() || !data.canSend}>
              {test.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
              Tester
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
