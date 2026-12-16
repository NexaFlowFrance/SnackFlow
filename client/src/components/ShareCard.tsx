import { Copy, Download, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";

/** Lien et QR code de la page de commande, à donner aux clients. */
export function ShareCard() {
  const { data: share } = trpc.snacks.shareInfo.useQuery();
  if (!share) return null;

  const copy = async () => {
    await navigator.clipboard.writeText(share.url);
    toast.success("Lien copié");
  };

  return (
    <div className="flex flex-col items-center gap-5 rounded-xl border bg-card p-5 sm:flex-row">
      <img src={share.qrCode} alt="QR code de votre page de commande" className="size-28 shrink-0 rounded-lg border p-1" />
      <div className="min-w-0 flex-1 text-center sm:text-left">
        <p className="text-sm font-semibold">Votre page de commande</p>
        <p className="mt-0.5 break-all text-[13px] text-muted-foreground">{share.url}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
          <Button size="sm" variant="outline" onClick={copy}><Copy /> Copier le lien</Button>
          <Button size="sm" variant="outline" asChild>
            <a href={share.qrCode} download="qr-code-commande.png"><Download /> Télécharger le QR code</a>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href={share.url} target="_blank" rel="noopener noreferrer"><ExternalLink /> Voir ma page</a>
          </Button>
        </div>
        <p className="mt-2.5 text-xs text-muted-foreground">Imprimez le QR code sur vos menus, votre vitrine et vos sacs.</p>
      </div>
    </div>
  );
}
