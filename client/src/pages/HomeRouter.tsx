import { useEffect } from "react";
import { Loader2, MapPin, Store } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import OrderPage from "./OrderPage";

/**
 * Page d'accueil.
 * - Un seul restaurant : sa page de commande, directement.
 * - Plusieurs restaurants : la liste des restaurants.
 */
export default function HomeRouter() {
  const [, navigate] = useLocation();
  const { data: systemInfo, isLoading: systemLoading } = trpc.system.info.useQuery(undefined, { staleTime: Infinity });
  const { data: snacks, isLoading: snacksLoading } = trpc.snacks.list.useQuery(undefined, { staleTime: 60_000 });

  // Installation toute neuve : le restaurant n'a pas encore de nom
  const needsSetup = systemInfo?.isStandaloneMode === true && snacks !== undefined && snacks.length === 0;
  useEffect(() => {
    if (needsSetup) navigate("/setup-standalone", { replace: true });
  }, [needsSetup, navigate]);

  if (systemLoading || snacksLoading || needsSetup) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (systemInfo?.isStandaloneMode) return <OrderPage />;

  return (
    <div className="min-h-screen bg-panel">
      <main className="container max-w-3xl py-12 space-y-8">
        <div className="text-center">
          <img src="/logo.png" alt="SnackFlow" className="h-16 mx-auto mb-4" />
          <h1 className="text-3xl font-bold">Commandez en ligne</h1>
          <p className="text-gray-600">Choisissez votre restaurant.</p>
        </div>

        {!snacks || snacks.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-gray-600">Aucun restaurant n'est encore ouvert aux commandes.</CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {snacks.map(snack => (
              <Link key={snack.id} href={`/${snack.slug}`}>
                <Card className="hover:shadow-md transition-shadow cursor-pointer h-full">
                  <CardContent className="flex items-center gap-4">
                    {snack.logoUrl ? (
                      <img src={snack.logoUrl} alt="" className="h-16 w-16 rounded-xl object-cover flex-shrink-0" />
                    ) : (
                      <span className="h-16 w-16 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
                        <Store className="h-8 w-8 text-gray-400" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-lg truncate">{snack.name}</p>
                      {snack.address && (
                        <p className="text-sm text-gray-500 flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 flex-shrink-0" />
                          <span className="truncate">{snack.address}</span>
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}

        <p className="text-center text-sm text-gray-500">
          Vous êtes restaurateur ? <Link href="/login" className="font-medium text-[#fb575d]">Accéder à mon espace</Link>
        </p>
      </main>
    </div>
  );
}
