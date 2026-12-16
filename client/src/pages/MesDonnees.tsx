import { useState } from "react";
import { ArrowLeft, CheckCircle, Loader2, Mail, ShieldCheck, Trash2 } from "lucide-react";
import { useLocation } from "wouter";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePublicRestaurant } from "@/hooks/usePublicRestaurant";
import { euro } from "@/lib/format";
import { trpc } from "@/lib/trpc";

/**
 * Droits RGPD : consulter ou supprimer ses données personnelles.
 * Étape 1 : le client demande un lien, envoyé à son adresse email.
 * Étape 2 : avec ce lien (« ?t=… »), il voit ses données et peut les supprimer.
 */
export default function MesDonnees() {
  const [, navigate] = useLocation();
  const token = new URLSearchParams(window.location.search).get("t") ?? "";

  return (
    <div className="min-h-screen bg-panel">
      <header className="bg-white border-b shadow-sm">
        <div className="container py-3">
          <Button variant="ghost" onClick={() => navigate("/")}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Retour
          </Button>
        </div>
      </header>
      <main className="container py-8 max-w-xl space-y-6">
        <div className="text-center">
          <ShieldCheck className="h-10 w-10 mx-auto mb-2 text-[#fb575d]" />
          <h1 className="text-3xl font-bold">Mes données personnelles</h1>
          <p className="text-gray-600">Consultez ou supprimez les informations liées à votre adresse email.</p>
        </div>
        {token ? <DataView token={token} /> : <RequestForm />}
      </main>
    </div>
  );
}

function RequestForm() {
  const { snack, snacks, isLoading, chooseSlug, needsChoice } = usePublicRestaurant();
  const [email, setEmail] = useState("");
  const request = trpc.privacy.requestAccess.useMutation();

  if (request.data?.sent) {
    return (
      <Card>
        <CardContent className="py-8 text-center space-y-3">
          <Mail className="h-10 w-10 mx-auto text-green-600" />
          <p className="font-semibold">Vérifiez votre boîte mail</p>
          <p className="text-gray-600">
            Si des données sont liées à <strong>{email}</strong>, vous allez recevoir un lien valable 30 minutes pour les consulter ou les supprimer.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (request.data && !request.data.sent) {
    return (
      <Card>
        <CardContent className="py-8 text-center space-y-2 text-gray-700">
          <p className="font-semibold">Adressez votre demande directement au restaurant</p>
          {request.data.contactEmail && (
            <p>
              Email : <a className="text-[#fb575d] font-medium" href={`mailto:${request.data.contactEmail}`}>{request.data.contactEmail}</a>
            </p>
          )}
          {request.data.contactPhone && <p>Téléphone : {request.data.contactPhone}</p>}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recevoir mon lien d'accès</CardTitle>
        <CardDescription>Pour protéger vos données, nous vérifions que cette adresse email est bien la vôtre.</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Loader2 className="h-6 w-6 animate-spin text-gray-400 mx-auto" />
        ) : (
          <form
            className="space-y-4"
            onSubmit={event => {
              event.preventDefault();
              if (snack) request.mutate({ snackSlug: snack.slug, email: email.trim() });
            }}
          >
            {needsChoice && <RestaurantPicker snacks={snacks} value="" onChange={chooseSlug} />}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email utilisé pour vos commandes</Label>
              <Input id="email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="email@exemple.fr" />
            </div>
            {request.error && <p className="text-sm text-red-600">{request.error.message}</p>}
            <Button type="submit" disabled={!snack || request.isPending} className="w-full">
              {request.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Envoyer le lien"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function DataView({ token }: { token: string }) {
  const { data, isLoading, error } = trpc.privacy.getMyData.useQuery({ token }, { retry: false });
  const remove = trpc.privacy.deleteMyData.useMutation();
  const [confirming, setConfirming] = useState(false);

  if (isLoading) return <Loader2 className="h-8 w-8 animate-spin text-gray-400 mx-auto" />;

  if (error || !data) {
    return (
      <Card>
        <CardContent className="py-8 text-center space-y-3">
          <p className="font-semibold">Ce lien a expiré ou n'est plus valable.</p>
          <Button onClick={() => (window.location.href = "/mes-donnees")}>Demander un nouveau lien</Button>
        </CardContent>
      </Card>
    );
  }

  if (remove.isSuccess) {
    return (
      <Card>
        <CardContent className="py-8 text-center space-y-3">
          <CheckCircle className="h-10 w-10 mx-auto text-green-600" />
          <p className="font-semibold">Vos données ont été supprimées.</p>
          <p className="text-gray-600">Vos commandes passées sont conservées sans aucune information permettant de vous identifier.</p>
        </CardContent>
      </Card>
    );
  }

  const rows: Array<[string, string]> = [
    ["Email", data.email ?? ""],
    ["Commandes passées", String(data.ordersCount ?? 0)],
    ["Montant total", euro(Number(data.totalSpent ?? 0))],
    ["Points de fidélité", data.hasLoyaltyAccount ? String(data.loyaltyPoints) : "Aucun compte"],
    ["Codes promo utilisés", String(data.promoCodesUsed ?? 0)],
    ["Emails du restaurant", data.isOptedOutMarketing ? "Désinscrit" : "Inscrit"],
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Données détenues par {data.restaurantName}</CardTitle>
        <CardDescription>Voici ce qui est associé à votre adresse email.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <dl className="divide-y text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2">
              <dt className="text-gray-500">{label}</dt>
              <dd className="font-medium text-right">{value}</dd>
            </div>
          ))}
        </dl>

        {confirming ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 space-y-3">
            <p className="text-sm text-red-900">
              Votre nom, email, téléphone et adresse seront effacés de vos commandes, et votre compte fidélité supprimé. Cette action est définitive.
            </p>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setConfirming(false)}>Annuler</Button>
              <Button variant="destructive" className="flex-1" disabled={remove.isPending} onClick={() => remove.mutate({ token })}>
                {remove.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Supprimer définitivement"}
              </Button>
            </div>
            {remove.error && <p className="text-sm text-red-600">{remove.error.message}</p>}
          </div>
        ) : (
          <Button variant="outline" className="w-full text-red-600" onClick={() => setConfirming(true)}>
            <Trash2 className="h-4 w-4 mr-2" />
            Supprimer mes données
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
