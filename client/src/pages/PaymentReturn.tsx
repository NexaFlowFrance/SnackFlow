import { useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle, Clock, Loader2, XCircle } from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";

/**
 * Page de retour après le paiement en ligne.
 * Le serveur vérifie lui-même auprès du prestataire que la commande est payée :
 * cette page ne fait qu'afficher le résultat.
 */
export default function PaymentReturn() {
  const [, navigate] = useLocation();
  const query = new URLSearchParams(window.location.search);
  const orderNumber = query.get("commande") ?? "";
  const orderId = Number(query.get("id"));
  const key = query.get("cle") ?? "";
  const cancelled = query.get("annule") === "1";

  const confirm = trpc.orders.confirmPayment.useMutation();
  const [attempts, setAttempts] = useState(0);
  const started = useRef(false);

  const check = () => {
    if (!orderNumber || !Number.isInteger(orderId) || !key) return;
    confirm.mutate({ orderId, orderNumber, key });
    setAttempts(count => count + 1);
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    check();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Certains prestataires confirment avec quelques secondes de décalage : on revérifie
  const result = confirm.data;
  const stillWaiting = result?.status === "awaiting_payment" && !cancelled;
  useEffect(() => {
    if (!stillWaiting || attempts >= 20 || confirm.isPending) return;
    const timer = setTimeout(check, 3000);
    return () => clearTimeout(timer);
  }, [stillWaiting, attempts, confirm.isPending]); // eslint-disable-line react-hooks/exhaustive-deps

  const paid = result && result.paymentStatus === "paid" && result.status !== "cancelled";
  const refunded = result && ["refunded", "refunding"].includes(result.paymentStatus);

  let content: { icon: ReactNode; title: string; text: string; actions: ReactNode };

  if (!orderNumber || !key || confirm.isError) {
    content = {
      icon: <XCircle className="h-12 w-12 text-red-600" />,
      title: "Commande introuvable",
      text: "Ce lien n'est pas valide. Si vous avez payé, votre commande est bien enregistrée : retrouvez-la avec son numéro.",
      actions: <Button onClick={() => navigate("/track")} className="w-full">Suivre une commande</Button>,
    };
  } else if (paid) {
    content = {
      icon: <CheckCircle className="h-12 w-12 text-green-600" />,
      title: "Paiement confirmé",
      text: `Merci ! Votre commande ${orderNumber} est transmise au restaurant.`,
      actions: <Button onClick={() => navigate(`/track/${orderNumber}`)} size="lg" className="w-full">Suivre ma commande</Button>,
    };
  } else if (refunded) {
    content = {
      icon: <Clock className="h-12 w-12 text-amber-600" />,
      title: "Paiement remboursé",
      text: "Votre paiement est arrivé après l'annulation de la commande : il vous est remboursé intégralement. Vous pouvez repasser commande.",
      actions: <Button onClick={() => navigate("/")} className="w-full">Revenir au menu</Button>,
    };
  } else if (result && (result.status === "cancelled" || (cancelled && result.status === "awaiting_payment"))) {
    content = {
      icon: <XCircle className="h-12 w-12 text-red-600" />,
      title: "Paiement non abouti",
      text: "Rien n'a été débité. Vous pouvez reprendre le paiement ou repasser commande.",
      actions: (
        <div className="space-y-2">
          {result.paymentUrl && (
            <Button onClick={() => (window.location.href = result.paymentUrl!)} size="lg" className="w-full">Reprendre le paiement</Button>
          )}
          <Button onClick={() => navigate("/")} variant="outline" className="w-full">Revenir au menu</Button>
        </div>
      ),
    };
  } else if (stillWaiting && attempts >= 20) {
    content = {
      icon: <Clock className="h-12 w-12 text-amber-600" />,
      title: "Paiement en cours de confirmation",
      text: `La confirmation prend plus de temps que prévu. Votre commande ${orderNumber} partira en cuisine dès que le paiement sera validé.`,
      actions: (
        <div className="space-y-2">
          <Button onClick={() => navigate(`/track/${orderNumber}`)} className="w-full">Suivre ma commande</Button>
          {result?.paymentUrl && (
            <Button onClick={() => (window.location.href = result.paymentUrl!)} variant="outline" className="w-full">Reprendre le paiement</Button>
          )}
        </div>
      ),
    };
  } else {
    content = {
      icon: <Loader2 className="h-12 w-12 text-gray-400 animate-spin" />,
      title: "Vérification du paiement…",
      text: "Un instant, nous confirmons votre paiement. Ne fermez pas cette page.",
      actions: null,
    };
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-panel px-4 py-8">
      <Card className="max-w-md w-full">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3">{content.icon}</div>
          <CardTitle className="text-2xl">{content.title}</CardTitle>
          <CardDescription className="text-base">{content.text}</CardDescription>
        </CardHeader>
        <CardContent>{content.actions}</CardContent>
      </Card>
    </div>
  );
}
