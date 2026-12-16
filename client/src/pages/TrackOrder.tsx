import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Bell, CheckCircle, ChefHat, Clock, CreditCard, Loader2, Phone, Search, UtensilsCrossed, XCircle } from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { euro, hourMinute } from "@/lib/format";
import { trpc } from "@/lib/trpc";

const STEPS = [
  { status: "pending", label: "Reçue", icon: Clock },
  { status: "validated", label: "Validée", icon: CheckCircle },
  { status: "preparing", label: "En préparation", icon: ChefHat },
  { status: "ready", label: "Prête", icon: UtensilsCrossed },
] as const;

const STATUS_TEXT: Record<string, string> = {
  awaiting_payment: "En attente de votre paiement",
  pending: "Le restaurant a bien reçu votre commande et va la valider.",
  validated: "Votre commande est validée.",
  preparing: "Votre commande est en cours de préparation.",
  ready: "Votre commande est prête !",
  refused: "Le restaurant n'a pas pu accepter votre commande.",
  cancelled: "Cette commande a été annulée : le paiement n'a pas abouti.",
};

const FINAL_STATUSES = ["ready", "refused", "cancelled"];

/** Suivi d'une commande par son numéro. La page se met à jour toute seule. */
export default function TrackOrder({ params }: { params?: { orderNumber?: string } }) {
  const [, navigate] = useLocation();
  const [input, setInput] = useState(params?.orderNumber ?? "");
  const [orderNumber, setOrderNumber] = useState(params?.orderNumber ?? "");
  const [notify, setNotify] = useState(false);
  const lastStatus = useRef<string | null>(null);

  const { data: order, isLoading, error } = trpc.orders.getByNumber.useQuery(
    { orderNumber },
    {
      enabled: !!orderNumber,
      retry: false,
      // Tant que la commande n'est pas terminée, on vérifie toutes les 10 secondes
      refetchInterval: query => (query.state.data && FINAL_STATUSES.includes(query.state.data.status) ? false : 10_000),
    },
  );

  // Notification du navigateur quand l'état change (tant que cette page reste ouverte)
  useEffect(() => {
    if (!order) return;
    const previous = lastStatus.current;
    lastStatus.current = order.status;
    if (!notify || !previous || previous === order.status || !("Notification" in window)) return;
    if (Notification.permission === "granted") {
      new Notification(`Commande ${order.orderNumber}`, { body: STATUS_TEXT[order.status] ?? "", icon: "/icons/icon-192x192.png" });
    }
  }, [order, notify]);

  const enableNotifications = async () => {
    if (!("Notification" in window)) return;
    const permission = await Notification.requestPermission();
    setNotify(permission === "granted");
  };

  const search = () => {
    const value = input.trim().toUpperCase();
    if (!value) return;
    setOrderNumber(value);
    navigate(`/track/${encodeURIComponent(value)}`, { replace: true });
  };

  const themeColor = order?.snack?.themeColor && /^#[0-9a-fA-F]{6}$/.test(order.snack.themeColor) ? order.snack.themeColor : "#fb575d";
  const stepIndex = order ? STEPS.findIndex(step => step.status === order.status) : -1;
  const stopped = order && ["refused", "cancelled"].includes(order.status);

  return (
    <div className="min-h-screen bg-panel animate-in fade-in duration-300">
      <header className="bg-white border-b shadow-sm">
        <div className="container py-3 flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={() => navigate(order?.snack ? `/${order.snack.slug}` : "/")}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Retour au menu
          </Button>
          {order?.snack && <span className="font-semibold truncate">{order.snack.name}</span>}
        </div>
      </header>

      <main className="container py-8 max-w-2xl space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-gray-900 mb-1">Suivre ma commande</h1>
          <p className="text-gray-600">Saisissez le numéro reçu lors de votre commande.</p>
        </div>

        <Card>
          <CardContent>
            <form
              className="flex gap-2"
              onSubmit={event => {
                event.preventDefault();
                search();
              }}
            >
              <div className="flex-1">
                <Label htmlFor="orderNumber" className="sr-only">Numéro de commande</Label>
                <Input id="orderNumber" value={input} maxLength={20} onChange={e => setInput(e.target.value.toUpperCase())} placeholder="Ex. : JEDU0001" autoCapitalize="characters" />
              </div>
              <Button type="submit" className="text-white" style={{ background: themeColor }}>
                <Search className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Rechercher</span>
              </Button>
            </form>
          </CardContent>
        </Card>

        {orderNumber && isLoading && (
          <div className="flex justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
          </div>
        )}

        {orderNumber && error && (
          <Card>
            <CardContent className="py-8 text-center text-gray-600">
              Aucune commande ne porte le numéro <strong>{orderNumber}</strong>. Vérifiez votre saisie.
            </CardContent>
          </Card>
        )}

        {order && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-3">
                <span>Commande {order.orderNumber}</span>
                {!FINAL_STATUSES.includes(order.status) && <Loader2 className="h-4 w-4 animate-spin text-gray-400" aria-label="Mise à jour automatique" />}
              </CardTitle>
              <CardDescription>
                {order.orderType === "delivery" ? "Livraison prévue" : "Retrait prévu"} à {hourMinute(order.pickupTime)}
                {order.snack && order.snack.prepDelayMinutes > 0 && !FINAL_STATUSES.includes(order.status) && (
                  <> · le restaurant annonce environ {order.snack.prepDelayMinutes} min de délai supplémentaire</>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* État */}
              {stopped ? (
                <div className="flex items-start gap-3 rounded-lg bg-red-50 border border-red-200 p-4 text-red-900">
                  <XCircle className="h-6 w-6 flex-shrink-0 text-red-600" />
                  <div>
                    <p className="font-semibold">{STATUS_TEXT[order.status]}</p>
                    {order.refusalReason && <p className="text-sm mt-1">Motif : {order.refusalReason}</p>}
                    {["refunded", "refunding"].includes(order.paymentStatus) && (
                      <p className="text-sm mt-1">Votre paiement en ligne vous est remboursé intégralement.</p>
                    )}
                  </div>
                </div>
              ) : order.status === "awaiting_payment" ? (
                <div className="flex items-start gap-3 rounded-lg bg-amber-50 border border-amber-200 p-4 text-amber-900">
                  <CreditCard className="h-6 w-6 flex-shrink-0 text-amber-600" />
                  <p>
                    <span className="font-semibold">{STATUS_TEXT.awaiting_payment}.</span> La commande partira en cuisine dès que le paiement sera confirmé.
                  </p>
                </div>
              ) : (
                <div>
                  <ol className="flex items-start justify-between">
                    {STEPS.map((step, index) => {
                      const done = index <= stepIndex;
                      const Icon = step.icon;
                      return (
                        <li key={step.status} className="flex-1 flex flex-col items-center text-center relative">
                          {index > 0 && (
                            <span className="absolute top-5 right-1/2 w-full h-1 -z-0" style={{ background: done ? themeColor : "#e5e7eb" }} />
                          )}
                          <span
                            className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full ${done ? "text-white" : "bg-gray-200 text-gray-400"} ${index === stepIndex ? "ring-4 ring-offset-2" : ""}`}
                            style={done ? { background: themeColor, ["--tw-ring-color" as string]: `${themeColor}55` } : undefined}
                          >
                            <Icon className="h-5 w-5" />
                          </span>
                          <span className={`mt-2 text-xs sm:text-sm ${done ? "font-semibold text-gray-900" : "text-gray-400"}`}>{step.label}</span>
                        </li>
                      );
                    })}
                  </ol>
                  <p className="text-center mt-5 font-medium">{STATUS_TEXT[order.status]}</p>
                </div>
              )}

              {!FINAL_STATUSES.includes(order.status) && "Notification" in window && (
                <Button variant="outline" className="w-full" onClick={enableNotifications} disabled={notify}>
                  <Bell className="h-4 w-4 mr-2" />
                  {notify ? "Vous serez prévenu tant que cette page reste ouverte" : "Me prévenir quand l'état change"}
                </Button>
              )}

              {/* Détail */}
              <div className="border-t pt-4 space-y-2 text-sm">
                {order.items.map(item => (
                  <div key={item.id} className="flex justify-between gap-3">
                    <span>{item.quantity} × {item.productName}</span>
                    <span className="text-gray-600">{euro(item.subtotal)}</span>
                  </div>
                ))}
                {order.discountAmount + order.loyaltyDiscount > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>Remise</span>
                    <span>-{euro(order.discountAmount + order.loyaltyDiscount)}</span>
                  </div>
                )}
                {order.deliveryCost > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>Livraison</span>
                    <span>{euro(order.deliveryCost)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-base pt-2 border-t">
                  <span>Total</span>
                  <span>{euro(order.totalAmount)}</span>
                </div>
                <p className="text-gray-500">
                  {order.paymentStatus === "paid" ? "Payée en ligne" : order.paymentStatus === "refunded" ? "Remboursée" : order.orderType === "delivery" ? "À régler à la livraison" : "À régler sur place"}
                </p>
              </div>

              {order.snack && (order.snack.phone || order.snack.address) && (
                <div className="border-t pt-4 text-sm text-gray-600 space-y-1">
                  <p className="font-semibold text-gray-900">{order.snack.name}</p>
                  {order.snack.address && <p>{order.snack.address}</p>}
                  {order.snack.phone && (
                    <a href={`tel:${order.snack.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 font-medium" style={{ color: themeColor }}>
                      <Phone className="h-4 w-4" />
                      {order.snack.phone}
                    </a>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
