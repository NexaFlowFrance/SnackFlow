import { Check } from "lucide-react";
import { Link } from "wouter";
import { Meter, PanelCard, Pill } from "@/components/panel";
import { ShareCard } from "@/components/ShareCard";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

/** Guide de démarrage du tableau de bord : disparaît dès que le restaurant est prêt à vendre. */
export function GettingStarted() {
  const { data: snack } = trpc.snacks.current.useQuery();
  const { data: products } = trpc.products.listAll.useQuery();
  const { data: hours } = trpc.openingHours.listMine.useQuery();

  if (!snack || !products || !hours) return null;

  const steps = [
    {
      done: products.length > 0,
      title: "Créez votre carte",
      text: "Ajoutez vos catégories et vos produits, avec leurs prix et leurs photos.",
      action: "Ouvrir la carte",
      href: "/manage",
    },
    {
      done: hours.some(h => !h.isClosed),
      title: "Indiquez vos horaires d'ouverture",
      text: "Vos clients ne peuvent commander que pendant ces horaires.",
      action: "Régler les horaires",
      href: "/settings#horaires",
    },
    {
      done: !!snack.logoUrl && !!snack.address,
      title: "Ajoutez votre logo et votre adresse",
      text: "Ils apparaissent sur votre page de commande et sur les tickets.",
      action: "Compléter",
      href: "/settings",
    },
    {
      done: snack.onlinePaymentAvailable,
      optional: true,
      title: "Activez le paiement en ligne",
      text: "Sans cela, vos clients règlent sur place.",
      action: "Configurer",
      href: "/settings#paiement",
    },
  ];
  const required = steps.filter(step => !step.optional);
  const done = required.filter(step => step.done).length;
  if (done === required.length) return null;

  return (
    <>
      <PanelCard
        title="Pour bien démarrer"
        description="Encore quelques réglages et vous pourrez prendre vos premières commandes."
        action={<span className="text-[13px] font-medium tabular-nums text-muted-foreground">{done} sur {required.length}</span>}
        bodyClassName="p-0 pt-4"
      >
        <div className="px-5 pb-4"><Meter value={done} max={required.length} /></div>
        <ol className="divide-y border-t">
          {steps.map((step, index) => (
            <li key={step.title} className="flex items-center gap-3 px-5 py-3.5">
              <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold", step.done ? "bg-emerald-600 text-white" : "bg-secondary text-muted-foreground")}>
                {step.done ? <Check className="size-3.5" /> : index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("flex flex-wrap items-center gap-2 text-sm font-medium", step.done && "text-muted-foreground")}>
                  {step.title}
                  {step.optional && <Pill>Facultatif</Pill>}
                </p>
                {!step.done && <p className="text-[13px] text-muted-foreground">{step.text}</p>}
              </div>
              {!step.done && (
                <Button size="sm" variant={step.optional ? "outline" : "default"} asChild>
                  <Link href={step.href}>{step.action}</Link>
                </Button>
              )}
            </li>
          ))}
        </ol>
      </PanelCard>
      {products.length > 0 && <ShareCard />}
    </>
  );
}
