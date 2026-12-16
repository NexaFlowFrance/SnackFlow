import { useState, type ReactNode } from "react";
import { ArrowLeft, CalendarClock, Mail, MapPin, MessageSquareText, Phone, Printer, Receipt, XCircle } from "lucide-react";
import { Link } from "wouter";
import { OrderItems } from "@/components/orders/OrderCard";
import { PickupTimeDialog, RefuseDialog } from "@/components/orders/OrderDialogs";
import { useOrderActions } from "@/components/orders/useOrderActions";
import { EmptyState, Page, PageHeader, PageLoader, PanelCard, PaymentPill, Pill, StatusPill } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { euro, hourMinute, plural } from "@/lib/format";
import { CHANNELS, channelOf, NEXT_STEP } from "@/lib/orderStatus";
import { trpc } from "@/lib/trpc";

const longDate = (date: Date | string) => new Date(date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-[13px] first:pt-0 last:pb-0">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

function Amount({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between"><dt className="text-muted-foreground">{label}</dt><dd className="tabular-nums">{value}</dd></div>;
}

export default function OrderDetail({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  const actions = useOrderActions();
  const [dialog, setDialog] = useState<"refuse" | "postpone" | null>(null);
  const { data: order, isLoading } = trpc.orders.getById.useQuery({ id }, { enabled: Number.isInteger(id), retry: false, refetchInterval: 15_000 });

  if (isLoading) return <PageLoader />;
  if (!order) {
    return (
      <Page>
        <EmptyState icon={Receipt} title="Commande introuvable">
          <Button variant="outline" className="mt-3" asChild><Link href="/orders">Retour aux commandes</Link></Button>
        </EmptyState>
      </Page>
    );
  }

  const closed = order.status === "ready" || order.status === "refused";
  const next = NEXT_STEP[order.status as keyof typeof NEXT_STEP];
  const channel = CHANNELS.find(c => c.key === channelOf(order)) ?? CHANNELS[0];
  const delivery = order.orderType === "delivery";
  const discount = order.discountAmount + order.loyaltyDiscount;
  const articles = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <Page>
      <Link href="/orders" className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" /> Commandes</Link>
      <PageHeader title={`Commande ${order.orderNumber}`} description={`Reçue ${longDate(order.createdAt)} à ${hourMinute(order.createdAt)}`}>
        <Button variant="outline" onClick={() => actions.print(order)}><Printer /> Imprimer</Button>
        {!closed && <Button variant="outline" onClick={() => setDialog("refuse")}><XCircle /> Refuser</Button>}
        {next && (
          <Button disabled={actions.updateStatus.isPending} onClick={() => actions.updateStatus.mutate({ id: order.id, status: next.status })}>
            <next.icon /> {next.label}
          </Button>
        )}
      </PageHeader>

      <div className="flex flex-wrap gap-1.5">
        <StatusPill status={order.status} />
        <PaymentPill order={order} />
        <Pill icon={channel.icon}>{channel.label}</Pill>
      </div>

      {order.status === "refused" && order.refusalReason && (
        <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-[13px] text-red-800"><XCircle className="mt-0.5 size-4 shrink-0" />Motif du refus : {order.refusalReason}</p>
      )}
      {order.notes && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900"><MessageSquareText className="mt-0.5 size-4 shrink-0" />{order.notes}</p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <PanelCard className="lg:col-span-2" title={plural(articles, "article")} description={closed ? undefined : "Cochez au fur et à mesure de la préparation"}>
          <OrderItems order={order} actions={actions} showPrices />
          <dl className="mt-4 space-y-1.5 border-t pt-4 text-[13px]">
            {discount > 0 && <Amount label="Remise" value={`- ${euro(discount)}`} />}
            {order.deliveryCost > 0 && <Amount label="Frais de livraison" value={euro(order.deliveryCost)} />}
            <div className="flex items-baseline justify-between"><dt className="font-semibold">Total TTC</dt><dd className="text-xl font-semibold tracking-tight tabular-nums">{euro(order.totalAmount)}</dd></div>
          </dl>
        </PanelCard>

        <div className="space-y-4">
          <PanelCard
            title={delivery ? "Livraison" : "Retrait"}
            action={!closed && <Button size="sm" variant="outline" onClick={() => setDialog("postpone")}><CalendarClock /> Changer</Button>}
          >
            <p className="text-2xl font-semibold tracking-tight tabular-nums">{hourMinute(order.pickupTime)}</p>
            <p className="text-[13px] text-muted-foreground first-letter:uppercase">{longDate(order.pickupTime)}</p>
            {delivery && order.deliveryAddress && (
              <a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(order.deliveryAddress)}`} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-start gap-2 border-t pt-3 text-[13px] hover:underline">
                <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{order.deliveryAddress}
              </a>
            )}
          </PanelCard>
          <PanelCard title="Client">
            <dl className="divide-y">
              <Row label="Nom">{order.customerName}</Row>
              {order.customerPhone && (
                <Row label="Téléphone">
                  <a href={`tel:${order.customerPhone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1.5 hover:underline"><Phone className="size-3.5 text-muted-foreground" />{order.customerPhone}</a>
                </Row>
              )}
              {order.customerEmail && (
                <Row label="Email">
                  <a href={`mailto:${order.customerEmail}`} className="inline-flex items-center gap-1.5 break-all hover:underline"><Mail className="size-3.5 shrink-0 text-muted-foreground" />{order.customerEmail}</a>
                </Row>
              )}
            </dl>
          </PanelCard>
        </div>
      </div>

      {dialog === "refuse" && <RefuseDialog order={order} actions={actions} onClose={() => setDialog(null)} />}
      {dialog === "postpone" && <PickupTimeDialog order={order} actions={actions} onClose={() => setDialog(null)} />}
    </Page>
  );
}
