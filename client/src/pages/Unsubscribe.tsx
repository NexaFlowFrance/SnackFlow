import { useEffect, useRef } from "react";
import { CheckCircle, Loader2, XCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";

/** Désinscription des emails d'un restaurant, via le lien signé présent dans chaque email. */
export default function Unsubscribe() {
  const token = new URLSearchParams(window.location.search).get("t") ?? "";
  const unsubscribe = trpc.privacy.unsubscribe.useMutation();
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !token) return;
    started.current = true;
    unsubscribe.mutate({ token });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-panel">
      <Card className="w-full max-w-md">
        <CardContent className="py-10 text-center space-y-3">
          {unsubscribe.isSuccess ? (
            <>
              <CheckCircle className="h-12 w-12 mx-auto text-green-600" />
              <p className="text-xl font-semibold">Vous êtes désinscrit</p>
              <p className="text-gray-600">
                Vous ne recevrez plus d'emails promotionnels de {unsubscribe.data.restaurantName || "ce restaurant"}. Les emails liés à vos commandes continuent de vous être envoyés.
              </p>
            </>
          ) : !token || unsubscribe.isError ? (
            <>
              <XCircle className="h-12 w-12 mx-auto text-red-600" />
              <p className="text-xl font-semibold">Lien invalide</p>
              <p className="text-gray-600">Ce lien de désinscription n'est plus valable. Utilisez celui du dernier email reçu.</p>
            </>
          ) : (
            <Loader2 className="h-10 w-10 mx-auto animate-spin text-gray-400" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
