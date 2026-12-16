import { toast } from "sonner";
import { printTicket } from "@/lib/ticket";
import { trpc, type RouterOutputs } from "@/lib/trpc";

export type OrderWithItems = RouterOutputs["orders"]["list"][number];

/** Actions sur une commande, identiques sur le mur de commandes et dans le détail. */
export function useOrderActions() {
  const utils = trpc.useUtils();
  const { data: snack } = trpc.snacks.current.useQuery();
  const refresh = () => Promise.all([utils.orders.invalidate(), utils.statistics.overview.invalidate()]);
  const onError = (error: { message: string }) => {
    toast.error(error.message);
  };

  const updateStatus = trpc.orders.updateStatus.useMutation({
    onSuccess: data => {
      refresh();
      if (data.refund === "refunded") toast.success("Commande refusée : le client est remboursé automatiquement");
      else if (data.refund === "refund_failed") {
        toast.error("Le remboursement automatique a échoué : remboursez ce client depuis votre compte de paiement", { duration: 15_000 });
      } else toast.success("Commande mise à jour");
    },
    onError,
  });
  const toggleItem = trpc.orders.toggleItemPrepared.useMutation({ onSuccess: refresh, onError });
  const updatePickupTime = trpc.orders.updatePickupTime.useMutation({
    onSuccess: () => {
      refresh();
      toast.success("Heure modifiée");
    },
    onError,
  });

  const print = (order: OrderWithItems) => {
    if (!printTicket(order, snack)) toast.error("Autorisez les fenêtres surgissantes pour imprimer le ticket");
  };

  return { snack, updateStatus, toggleItem, updatePickupTime, print };
}

export type OrderActions = ReturnType<typeof useOrderActions>;
