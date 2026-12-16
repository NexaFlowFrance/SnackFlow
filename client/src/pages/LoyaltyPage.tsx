import { useState } from "react";
import { ArrowLeft, Gift, Loader2, Star } from "lucide-react";
import { useLocation } from "wouter";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePublicRestaurant } from "@/hooks/usePublicRestaurant";
import { euro } from "@/lib/format";
import { trpc } from "@/lib/trpc";

const rewardLabel = (type: string, value: number) =>
  type === "percentage" ? `${value} % de réduction` : type === "free_product" ? `Produit offert (jusqu'à ${euro(value)})` : `${euro(value)} de réduction`;

/** Programme de fidélité : un client consulte ses points avec son email. */
export default function LoyaltyPage() {
  const [, navigate] = useLocation();
  const { snack, snacks, isLoading, chooseSlug, needsChoice } = usePublicRestaurant();
  const [email, setEmail] = useState("");
  const [searched, setSearched] = useState("");

  const { data, isFetching } = trpc.loyalty.getCustomerBalance.useQuery(
    { snackId: snack?.id ?? 0, email: searched },
    { enabled: !!snack && !!searched, retry: false },
  );
  const themeColor = snack?.themeColor ?? "#fb575d";

  return (
    <div className="min-h-screen bg-panel">
      <header className="bg-white border-b shadow-sm">
        <div className="container py-3">
          <Button variant="ghost" onClick={() => navigate(snack ? `/${snack.slug}` : "/")}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Retour au menu
          </Button>
        </div>
      </header>

      <main className="container py-8 max-w-xl space-y-6">
        <div className="text-center">
          <Gift className="h-10 w-10 mx-auto mb-2" style={{ color: themeColor }} />
          <h1 className="text-3xl font-bold">Programme de fidélité</h1>
          {snack && <p className="text-gray-600">{snack.name}</p>}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Mes points</CardTitle>
            <CardDescription>Saisissez l'email utilisé lors de vos commandes.</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Loader2 className="h-6 w-6 animate-spin text-gray-400 mx-auto" />
            ) : (
              <form
                className="space-y-4"
                onSubmit={event => {
                  event.preventDefault();
                  if (snack) setSearched(email.trim().toLowerCase());
                }}
              >
                {needsChoice && <RestaurantPicker snacks={snacks} value="" onChange={chooseSlug} />}
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="email@exemple.fr" />
                </div>
                <Button type="submit" disabled={!snack || isFetching} className="w-full text-white" style={{ background: themeColor }}>
                  {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Voir mes points"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        {data && searched && (
          <Card>
            <CardContent className="space-y-5">
              {!data.program?.enabled ? (
                <p className="text-center text-gray-600">Ce restaurant n'a pas de programme de fidélité pour le moment.</p>
              ) : !data.customer ? (
                <p className="text-center text-gray-600">
                  Aucun point pour cette adresse pour l'instant. Vos points sont crédités dès que votre première commande est prête.
                </p>
              ) : (
                <div className="text-center">
                  <p className="flex items-center justify-center gap-2 text-4xl font-bold" style={{ color: themeColor }}>
                    <Star className="h-8 w-8 fill-yellow-400 text-yellow-400" />
                    {data.customer.points}
                  </p>
                  <p className="text-gray-600">points disponibles · {data.customer.ordersCount} commande{data.customer.ordersCount > 1 ? "s" : ""}</p>
                </div>
              )}

              {data.program?.enabled && data.rewards.length > 0 && (
                <div className="space-y-2">
                  <h2 className="font-semibold">Récompenses</h2>
                  {data.rewards.map(reward => {
                    const affordable = (data.customer?.points ?? 0) >= reward.pointsCost;
                    return (
                      <div key={reward.id} className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${affordable ? "" : "opacity-60"}`}>
                        <div>
                          <p className="font-medium">{reward.name}</p>
                          <p className="text-sm text-gray-500">{rewardLabel(reward.type, reward.value)}</p>
                        </div>
                        <span className="text-sm font-semibold whitespace-nowrap" style={{ color: themeColor }}>{reward.pointsCost} pts</span>
                      </div>
                    );
                  })}
                  <p className="text-xs text-gray-500">Pour utiliser vos points, choisissez une récompense au moment de commander.</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
