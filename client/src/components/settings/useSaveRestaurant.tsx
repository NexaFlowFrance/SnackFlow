import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { trpc, type RouterOutputs } from "@/lib/trpc";

export type Restaurant = NonNullable<RouterOutputs["snacks"]["current"]>;

/** Enregistrement des réglages du restaurant : chaque section n'envoie que ses propres champs. */
export function useSaveRestaurant() {
  const utils = trpc.useUtils();
  return trpc.snacks.update.useMutation({
    onSuccess: () => {
      utils.snacks.invalidate();
      toast.success("Réglages enregistrés");
    },
    onError: error => toast.error(error.message),
  });
}

export function SaveButton({ pending, onClick, disabled }: { pending: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <Button onClick={onClick} disabled={pending || disabled}>
      {pending ? <Loader2 className="animate-spin" /> : <Save />}
      Enregistrer
    </Button>
  );
}
