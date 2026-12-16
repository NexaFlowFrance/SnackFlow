import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/Field";
import { PanelCard } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { plural } from "@/lib/format";
import { trpc } from "@/lib/trpc";

/** Annonce envoyée par email à tous les clients qui ne se sont pas désinscrits. */
export function Broadcast() {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const { data: audience } = trpc.notifications.customersCount.useQuery();
  const count = audience?.count ?? 0;
  const send = trpc.notifications.broadcastEmail.useMutation({
    onSuccess: result => {
      toast.success(`Email envoyé à ${plural(result.sent, "client")}${result.failed ? ` (${plural(result.failed, "échec")})` : ""}`);
      setSubject("");
      setMessage("");
    },
    onError: error => toast.error(error.message),
  });
  const submit = () => {
    if (window.confirm(`Envoyer cet email à ${plural(count, "client")} ?`)) send.mutate({ subject, message });
  };

  return (
    <PanelCard title="Écrire à vos clients" description="Chaque email contient un lien de désinscription ; les clients désinscrits ne sont jamais contactés.">
      <div className="space-y-4">
        <Field id="broadcastSubject" label="Objet"><Input id="broadcastSubject" value={subject} onChange={e => setSubject(e.target.value)} placeholder="Fermeture exceptionnelle ce dimanche" /></Field>
        <Field id="broadcastMessage" label="Message"><Textarea id="broadcastMessage" rows={6} value={message} onChange={e => setMessage(e.target.value)} placeholder="Bonjour," /></Field>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={submit} disabled={send.isPending || !subject.trim() || !message.trim() || count === 0 || !audience?.canSend}>
            {send.isPending ? <Loader2 className="animate-spin" /> : <Send />}
            Envoyer à {plural(count, "client")}
          </Button>
          {audience && !audience.canSend && <p className="text-[13px] text-muted-foreground">Configurez d'abord l'envoi des emails ci-dessus.</p>}
        </div>
      </div>
    </PanelCard>
  );
}
