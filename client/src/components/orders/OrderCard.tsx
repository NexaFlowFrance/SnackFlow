import { Bike, CalendarClock, Clock, Eye, MessageSquareText, MoreHorizontal, Phone, Printer, XCircle } from "lucide-react";
import { Link } from "wouter";
import { OrderTimer } from "@/components/OrderTimer";
import { PaymentPill, Pill } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { euro, hourMinute } from "@/lib/format";
import { CHANNELS, channelOf, NEXT_STEP } from "@/lib/orderStatus";
import { cn } from "@/lib/utils";
import type { OrderActions, OrderWithItems } from "./useOrderActions";

/** Articles d'une commande, à cocher au fur et à mesure de la préparation. */
export function OrderItems({ order, actions, showPrices }: { order: OrderWithItems; actions: OrderActions; showPrices?: boolean }) {
  const closed = order.status === "ready" || order.status === "refused";
  return (
    <ul className={cn(showPrices ? "divide-y" : "space-y-1")}>
      {order.items.map(item => (
        <li key={item.id} className={cn(showPrices && "py-3 first:pt-0 last:pb-0")}>
          <label className={cn("flex items-start gap-2.5 rounded-md text-[13px]", !closed && "cursor-pointer", !showPrices && "-mx-1.5 px-1.5 py-1 hover:bg-accent")}>
            {!closed && (
              <Checkbox
                checked={item.isPrepared}
                onCheckedChange={() => actions.toggleItem.mutate({ orderId: order.id, itemId: item.id, isPrepared: !item.isPrepared })}
                className="mt-0.5"
                aria-label={`${item.productName} préparé`}
              />
            )}
            <span className={cn("min-w-0 flex-1", item.isPrepared && !closed && "text-muted-foreground line-through")}>
              <span className="font-semibold tabular-nums">{item.quantity} ×</span> <span className="font-medium">{item.productName}</span>
              {item.supplements.length > 0 && <span className="block text-xs text-muted-foreground">{item.supplements.map(s => s.name).join(", ")}</span>}
              {item.comment && (
                <span className="mt-0.5 flex items-start gap-1 text-xs font-medium text-amber-800">
                  <MessageSquareText className="mt-0.5 size-3 shrink-0" />{item.comment}
                </span>
              )}
            </span>
            {showPrices && <span className="font-medium tabular-nums">{euro(item.subtotal)}</span>}
          </label>
        </li>
      ))}
    </ul>
  );
}

export function OrderCard({ order, actions, now, onRefuse, onPostpone }: {
  order: OrderWithItems;
  actions: OrderActions;
  now: number;
  onRefuse: () => void;
  onPostpone: () => void;
}) {
  const channel = CHANNELS.find(c => c.key === channelOf(order)) ?? CHANNELS[0];
  const closed = order.status === "ready" || order.status === "refused";
  const next = NEXT_STEP[order.status as keyof typeof NEXT_STEP];
  const pickup = new Date(order.pickupTime);
  const minutes = Math.round((pickup.getTime() - now) / 60_000);
  const late = !closed && minutes < 0;
  const today = pickup.toDateString() === new Date(now).toDateString();
  const busy = actions.updateStatus.isPending && actions.updateStatus.variables?.id === order.id;
  const autoRefuse = actions.snack?.autoRefuseMinutes ?? 0;

  return (
    <article className="rounded-xl border bg-card shadow-xs">
      <header className="flex items-start gap-2 p-3">
        <div className="min-w-0 flex-1">
          <Link href={`/order-detail/${order.id}`} className="text-[15px] font-semibold tracking-tight hover:underline">{order.orderNumber}</Link>
          <p className="truncate text-[13px] text-muted-foreground">{order.customerName}</p>
        </div>
        <div className="text-right">
          <p className={cn("flex items-center justify-end gap-1 text-[15px] font-semibold tabular-nums", late && "text-red-600")}>
            <Clock className="size-3.5" />{hourMinute(order.pickupTime)}
          </p>
          {!closed && (
            <p className={cn("text-xs", late ? "font-medium text-red-600" : "text-muted-foreground")}>
              {!today
                ? pickup.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })
                : late ? `${-minutes} min de retard` : `dans ${minutes} min`}
            </p>
          )}
        </div>
      </header>

      <div className="space-y-3 px-3 pb-3">
        <div className="flex flex-wrap gap-1.5">
          <Pill icon={channel.icon}>{channel.short}</Pill>
          <PaymentPill order={order} />
        </div>

        {order.status === "pending" && autoRefuse > 0 && <OrderTimer since={order.updatedAt} maxMinutes={autoRefuse} />}

        {!closed && (
          <div className="border-t pt-2.5">
            <OrderItems order={order} actions={actions} />
          </div>
        )}

        {order.notes && !closed && (
          <p className="flex items-start gap-2 rounded-md bg-amber-50 px-2.5 py-2 text-[13px] text-amber-900">
            <MessageSquareText className="mt-0.5 size-3.5 shrink-0" />{order.notes}
          </p>
        )}
        {order.orderType === "delivery" && order.deliveryAddress && !closed && (
          <p className="flex items-start gap-2 text-[13px] text-muted-foreground"><Bike className="mt-0.5 size-3.5 shrink-0" />{order.deliveryAddress}</p>
        )}

        <div className="flex items-center justify-between border-t pt-3">
          {order.customerPhone ? (
            <a href={`tel:${order.customerPhone.replace(/\s/g, "")}`} className="flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
              <Phone className="size-3.5" />{order.customerPhone}
            </a>
          ) : <span />}
          <span className="text-[15px] font-semibold tabular-nums">{euro(order.totalAmount)}</span>
        </div>

        <div className="flex gap-2">
          {next && (
            <Button className="min-w-0 flex-1 px-3" disabled={busy} onClick={() => actions.updateStatus.mutate({ id: order.id, status: next.status })}>
              <next.icon />{next.label}
            </Button>
          )}
          {order.status === "pending" && <Button variant="outline" className="px-3" onClick={onRefuse} disabled={busy}>Refuser</Button>}
          {closed && <Button variant="outline" className="flex-1" asChild><Link href={`/order-detail/${order.id}`}><Eye /> Détail</Link></Button>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="Autres actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => actions.print(order)}><Printer /> Imprimer le ticket</DropdownMenuItem>
              {!closed && <DropdownMenuItem onClick={onPostpone}><CalendarClock /> Changer l'heure</DropdownMenuItem>}
              <DropdownMenuItem asChild><Link href={`/order-detail/${order.id}`}><Eye /> Voir le détail</Link></DropdownMenuItem>
              {!closed && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={onRefuse}><XCircle /> Refuser la commande</DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </article>
  );
}
