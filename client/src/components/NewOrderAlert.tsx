import { useEffect } from "react";
import { BellRing } from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";

/** Nouvelle commande, en grand : lisible de loin dans une cuisine. Se ferme toute seule. */
export default function NewOrderAlert({ orderNumber, customerName, onDismiss, closeAfterMs = 10_000 }: {
  orderNumber: string;
  customerName: string;
  onDismiss: () => void;
  closeAfterMs?: number;
}) {
  const [, navigate] = useLocation();

  useEffect(() => {
    const timer = setTimeout(onDismiss, closeAfterMs);
    return () => clearTimeout(timer);
  }, [closeAfterMs, onDismiss]);

  return (
    <Dialog open onOpenChange={open => !open && onDismiss()}>
      <DialogContent className="overflow-hidden p-0 text-center sm:max-w-md">
        <div className="h-1.5 origin-left animate-[countdown_linear_forwards] bg-primary motion-reduce:animate-none" style={{ animationDuration: `${closeAfterMs}ms` }} />
        <div className="px-6 pb-6 pt-4">
          <span className="relative mx-auto flex size-20 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-primary/20 motion-reduce:hidden" />
            <span className="relative flex size-20 items-center justify-center rounded-full bg-primary text-white"><BellRing className="size-9" /></span>
          </span>
          <DialogTitle className="mt-5 text-lg font-semibold text-muted-foreground">Nouvelle commande</DialogTitle>
          <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">{orderNumber}</p>
          <DialogDescription className="mt-1 text-xl text-foreground">{customerName}</DialogDescription>
          <DialogFooter className="mt-6 sm:justify-center">
            <Button variant="outline" size="lg" onClick={onDismiss}>Fermer</Button>
            <Button size="lg" onClick={() => { onDismiss(); navigate("/orders"); }}>Voir les commandes</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
