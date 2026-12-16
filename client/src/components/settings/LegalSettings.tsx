import { useState } from "react";
import { FileText } from "lucide-react";
import { PanelCard } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { legalNotice, termsOfSale } from "@/lib/legalTemplates";
import { SaveButton, useSaveRestaurant, type Restaurant } from "./useSaveRestaurant";

export function LegalSettings({ restaurant }: { restaurant: Restaurant }) {
  const save = useSaveRestaurant();
  const [legalText, setLegalText] = useState(restaurant.legalText ?? "");
  const [cguText, setCguText] = useState(restaurant.cguText ?? "");
  const editor = (title: string, description: string, value: string, onChange: (text: string) => void, template: (restaurant: Restaurant) => string) => (
    <PanelCard
      title={title}
      description={description}
      action={
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            if (!value.trim() || window.confirm("Remplacer le texte actuel par le modèle ?")) onChange(template(restaurant));
          }}
        >
          <FileText /> Partir du modèle
        </Button>
      }
    >
      <Textarea aria-label={title} rows={14} maxLength={20000} value={value} onChange={e => onChange(e.target.value)} className="text-[13px] leading-relaxed" />
    </PanelCard>
  );

  return (
    <div className="space-y-4">
      {editor("Mentions légales", "Obligatoires sur votre page de commande", legalText, setLegalText, legalNotice)}
      {editor("Conditions générales de vente", "Acceptées par vos clients au moment de commander", cguText, setCguText, termsOfSale)}
      <p className="text-[13px] text-muted-foreground">
        Les modèles reprennent les informations de votre restaurant. Complétez les passages entre crochets et faites-les relire par un professionnel du droit.
      </p>
      <SaveButton pending={save.isPending} onClick={() => save.mutate({ legalText, cguText })} />
    </div>
  );
}
