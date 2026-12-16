import { useEffect, useState } from "react";
import { Loader2, Store } from "lucide-react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";

/** Transforme « Chez Sam & Léa » en « chez-sam-lea » (adresse web du restaurant). */
function toSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "restaurant"
  );
}

/**
 * Première ouverture d'une installation à un seul restaurant :
 * on demande simplement le nom et les coordonnées du restaurant.
 */
export default function StandaloneSetup() {
  const [, navigate] = useLocation();
  const { data: systemInfo } = trpc.system.info.useQuery(undefined, { staleTime: Infinity });
  const { data: snacks } = trpc.snacks.list.useQuery();

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  // Déjà configuré (ou installation multi-établissements) : rien à faire ici
  const alreadyDone = systemInfo?.isStandaloneMode === false || (snacks !== undefined && snacks.length > 0);
  useEffect(() => {
    if (alreadyDone) navigate("/", { replace: true });
  }, [alreadyDone, navigate]);

  const save = trpc.snacks.updateStandaloneRestaurant.useMutation({
    onSuccess: () => {
      toast.success("Votre restaurant est créé. Connectez-vous pour ajouter votre menu.");
      // Rechargement complet : la page d'accueil devient la page de commande
      window.location.href = "/login";
    },
    onError: error => toast.error(error.message || "Enregistrement impossible"),
  });

  if (!systemInfo || snacks === undefined || alreadyDone) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-panel flex items-center justify-center p-4">
      <Card className="max-w-xl w-full">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 h-14 w-14 rounded-full bg-[#fb575d]/10 flex items-center justify-center">
            <Store className="h-7 w-7 text-[#fb575d]" />
          </div>
          <CardTitle className="text-2xl">Bienvenue sur SnackFlow</CardTitle>
          <CardDescription className="text-base">
            Commençons par votre restaurant. Vous pourrez tout modifier plus tard dans les réglages.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={event => {
              event.preventDefault();
              if (!name.trim()) return void toast.error("Indiquez le nom de votre restaurant");
              save.mutate({
                name: name.trim(),
                slug: toSlug(name),
                address: address.trim() || undefined,
                phone: phone.trim() || undefined,
                email: email.trim() || undefined,
              });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="name">Nom du restaurant *</Label>
              <Input id="name" autoFocus required maxLength={120} value={name} onChange={e => setName(e.target.value)} placeholder="Ex. : Le Comptoir" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="address">Adresse</Label>
              <Input id="address" maxLength={300} value={address} onChange={e => setAddress(e.target.value)} placeholder="12 rue des Gourmands, 57000 Metz" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">Téléphone</Label>
              <Input id="phone" type="tel" maxLength={40} value={phone} onChange={e => setPhone(e.target.value)} placeholder="03 87 00 00 00" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email du restaurant</Label>
              <Input id="email" type="email" maxLength={320} value={email} onChange={e => setEmail(e.target.value)} placeholder="contact@mon-restaurant.fr" />
              <p className="text-xs text-gray-500 mt-1">Vous y recevrez une alerte à chaque nouvelle commande.</p>
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={save.isPending}>
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Créer mon restaurant"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
