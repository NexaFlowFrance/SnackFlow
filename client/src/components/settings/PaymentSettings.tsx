import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle, ExternalLink, Loader2, Store } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";

type Mode = "onsite" | "online" | "choice";

const MODES: Array<{ value: Mode; title: string; text: string }> = [
  { value: "choice", title: "Au choix du client", text: "Le client choisit de payer en ligne ou sur place." },
  { value: "online", title: "En ligne obligatoire", text: "Toute commande est payée avant d'arriver en cuisine." },
  { value: "onsite", title: "Sur place uniquement", text: "Le paiement en ligne est suspendu, vos clés sont conservées." },
];

/**
 * Réglage du paiement en ligne.
 * Le restaurateur choisit son prestataire, colle ses clés, et SnackFlow vérifie
 * la connexion avant d'enregistrer. L'argent arrive directement sur son compte.
 */
export function PaymentSettings() {
  const utils = trpc.useUtils();
  const { data: providers = [] } = trpc.payments.providers.useQuery();
  const { data: settings, isLoading, error } = trpc.payments.getSettings.useQuery(undefined, { retry: false });

  const [providerId, setProviderId] = useState("none");
  const [mode, setMode] = useState<Mode>("choice");
  const [secretKey, setSecretKey] = useState("");
  const [publicKey, setPublicKey] = useState("");

  useEffect(() => {
    if (!settings) return;
    setProviderId(settings.provider);
    setMode(settings.provider === "none" ? "choice" : (settings.mode as Mode));
    setPublicKey(settings.publicKey ?? "");
    setSecretKey("");
  }, [settings]);

  const save = trpc.payments.saveSettings.useMutation({
    onSuccess: () => {
      toast.success(providerId === "none" ? "Paiement en ligne désactivé" : "Connexion vérifiée : le paiement en ligne est prêt");
      void utils.payments.getSettings.invalidate();
      void utils.snacks.current.invalidate();
    },
    onError: failure => toast.error(failure.message, { duration: 10000 }),
  });

  if (error) {
    return (
      <Alert>
        <AlertDescription>Seul le responsable du restaurant peut régler le paiement en ligne.</AlertDescription>
      </Alert>
    );
  }
  if (isLoading || !settings) return <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto my-8" />;

  const provider = providers.find(p => p.id === providerId);
  const sameProvider = settings.provider === providerId;
  const keyAlreadySaved = sameProvider && settings.keyConfigured;
  const active = settings.provider !== "none" && settings.keyConfigured && settings.mode !== "onsite";

  const optionClass = (selected: boolean) =>
    `text-left rounded-lg border-2 p-4 transition-colors ${selected ? "border-[#fb575d] bg-[#fb575d]/5" : "border-gray-200 hover:border-gray-300"}`;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Paiement en ligne</CardTitle>
          <CardDescription className="text-[13px]">
            Vos clients paient par carte sur la page sécurisée de votre prestataire. L'argent arrive directement sur votre compte :
            SnackFlow ne prend aucune commission et ne voit jamais les cartes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className={`flex items-center gap-3 rounded-lg border p-3 ${active ? "bg-green-50 border-green-200" : "bg-gray-50"}`}>
            {active ? <CheckCircle className="h-5 w-5 text-green-600" /> : <Store className="h-5 w-5 text-muted-foreground" />}
            <p className="text-sm font-medium">
              {active
                ? `Paiement en ligne actif avec ${providers.find(p => p.id === settings.provider)?.label ?? settings.provider}`
                : "Vos clients paient actuellement sur place"}
            </p>
          </div>

          {!settings.siteIsHttps && (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                Votre site n'est pas en HTTPS (adresse commençant par https://). Les prestataires de paiement l'exigent :
                activez d'abord le HTTPS avec un nom de domaine.
              </AlertDescription>
            </Alert>
          )}

          {/* 1. Prestataire */}
          <div className="space-y-2">
            <Label>1. Votre prestataire de paiement</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {providers.map(p => (
                <button key={p.id} type="button" onClick={() => setProviderId(p.id)} className={optionClass(providerId === p.id)}>
                  <p className="font-semibold">{p.label}</p>
                  <p className="text-sm text-muted-foreground mt-1">{p.tagline}</p>
                </button>
              ))}
              <button type="button" onClick={() => setProviderId("none")} className={optionClass(providerId === "none")}>
                <p className="font-semibold">Aucun</p>
                <p className="text-sm text-muted-foreground mt-1">Pas de paiement en ligne : vos clients règlent sur place.</p>
              </button>
            </div>
          </div>

          {provider && (
            <>
              {/* 2. Clés */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>2. Vos identifiants {provider.label}</Label>
                  <a href={provider.website} target="_blank" rel="noopener noreferrer" className="text-sm text-[#fb575d] inline-flex items-center gap-1">
                    Ouvrir un compte {provider.label} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="payment-secret">{provider.secretKeyField.label}</Label>
                  <Input
                    id="payment-secret"
                    type="password"
                    autoComplete="off"
                    value={secretKey}
                    onChange={e => setSecretKey(e.target.value)}
                    placeholder={keyAlreadySaved ? "•••••••• (déjà enregistrée, laissez vide pour la conserver)" : provider.secretKeyField.placeholder}
                  />
                  <p className="text-xs text-muted-foreground mt-1">{provider.secretKeyField.help}</p>
                </div>

                {provider.publicKeyField && (
                  <div className="space-y-2">
                    <Label htmlFor="payment-public">{provider.publicKeyField.label}</Label>
                    <Input id="payment-public" autoComplete="off" value={publicKey} onChange={e => setPublicKey(e.target.value)} placeholder={provider.publicKeyField.placeholder} />
                    <p className="text-xs text-muted-foreground mt-1">{provider.publicKeyField.help}</p>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  Votre clé est chiffrée avant d'être enregistrée et n'est plus jamais affichée. Pour vos premiers essais, utilisez les clés « test » de votre prestataire.
                </p>
              </div>

              {/* 3. Mode */}
              <div className="space-y-2">
                <Label>3. Comment vos clients paient-ils ?</Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {MODES.map(option => (
                    <button key={option.value} type="button" onClick={() => setMode(option.value)} className={optionClass(mode === option.value)}>
                      <p className="font-semibold">{option.title}</p>
                      <p className="text-sm text-muted-foreground mt-1">{option.text}</p>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Montant minimum d'un paiement en ligne avec {provider.label} : {(provider.minAmount / 100).toFixed(2).replace(".", ",")} €.
                  Si vous refusez une commande payée, le client est remboursé automatiquement.
                </p>
              </div>
            </>
          )}

          <Button
            onClick={() =>
              save.mutate({
                provider: providerId,
                mode: providerId === "none" ? "onsite" : mode,
                secretKey: secretKey.trim() || undefined,
                publicKey: publicKey.trim() || undefined,
              })
            }
            disabled={save.isPending}
          >
            {save.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Vérification de la connexion…
              </>
            ) : providerId === "none" ? (
              "Enregistrer"
            ) : (
              "Vérifier et enregistrer"
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
