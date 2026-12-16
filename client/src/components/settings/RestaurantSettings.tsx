import { useState } from "react";
import { Check } from "lucide-react";
import { Field, NumberInput } from "@/components/Field";
import { ImageUpload } from "@/components/ImageUpload";
import { PanelCard } from "@/components/panel";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { SaveButton, useSaveRestaurant, type Restaurant } from "./useSaveRestaurant";

const COLORS = [
  { value: "#fb575d", label: "Corail" },
  { value: "#dc2626", label: "Rouge" },
  { value: "#ea580c", label: "Orange" },
  { value: "#059669", label: "Vert" },
  { value: "#0891b2", label: "Turquoise" },
  { value: "#2563eb", label: "Bleu" },
  { value: "#7c3aed", label: "Violet" },
  { value: "#1f2937", label: "Anthracite" },
];

export function RestaurantSettings({ restaurant }: { restaurant: Restaurant }) {
  const save = useSaveRestaurant();
  const [form, setForm] = useState({
    name: restaurant.name,
    description: restaurant.description ?? "",
    address: restaurant.address ?? "",
    phone: restaurant.phone ?? "",
    email: restaurant.email ?? "",
    logoUrl: restaurant.logoUrl ?? "",
    legalName: restaurant.legalName ?? "",
    siret: restaurant.siret ?? "",
    tva: restaurant.tva ?? "",
    maxOrdersPerSlot: restaurant.maxOrdersPerSlot,
    autoRefuseMinutes: restaurant.autoRefuseMinutes,
    themeColor: restaurant.themeColor || "#fb575d",
  });
  const set = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }));
  const text = (key: "name" | "description" | "address" | "phone" | "email" | "legalName" | "siret" | "tva") => ({
    id: key,
    value: form[key],
    onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }),
  });
  const colorOk = /^#[0-9a-fA-F]{6}$/.test(form.themeColor);

  return (
    <div className="space-y-4">
      <PanelCard title="Coordonnées" description="Affichées sur votre page de commande et dans les emails">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="name" label="Nom du restaurant" className="sm:col-span-2"><Input {...text("name")} maxLength={120} /></Field>
          <Field id="description" label="Description" className="sm:col-span-2">
            <Textarea {...text("description")} rows={3} maxLength={1000} placeholder="Burgers maison et frites fraîches, au cœur du village" />
          </Field>
          <Field id="phone" label="Téléphone"><Input {...text("phone")} type="tel" placeholder="01 23 45 67 89" /></Field>
          <Field id="email" label="Email"><Input {...text("email")} type="email" placeholder="contact@monrestaurant.fr" /></Field>
          <Field id="address" label="Adresse" className="sm:col-span-2"><Input {...text("address")} placeholder="12 rue de la République, 75001 Paris" /></Field>
        </div>
      </PanelCard>

      <PanelCard title="Apparence de la page de commande">
        <div className="grid gap-5 sm:grid-cols-2">
          <ImageUpload label="Logo" imageUrl={form.logoUrl} onImageUrlChange={logoUrl => set({ logoUrl })} fit="contain" />
          <div className="space-y-3">
            <Field id="themeColor" label="Couleur principale" hint={colorOk ? undefined : "Format attendu : #fb575d"}>
              <div className="flex gap-2">
                <input type="color" value={colorOk ? form.themeColor : "#fb575d"} onChange={e => set({ themeColor: e.target.value })} aria-label="Choisir une couleur" className="size-9 shrink-0 cursor-pointer rounded-md border bg-card p-1" />
                <Input id="themeColor" value={form.themeColor} onChange={e => set({ themeColor: e.target.value })} maxLength={7} className="font-mono" />
              </div>
            </Field>
            <div className="flex flex-wrap gap-2">
              {COLORS.map(color => {
                const active = form.themeColor.toLowerCase() === color.value;
                return (
                  <button
                    key={color.value}
                    type="button"
                    title={color.label}
                    aria-label={color.label}
                    aria-pressed={active}
                    onClick={() => set({ themeColor: color.value })}
                    className={cn("flex size-8 items-center justify-center rounded-full text-white ring-offset-2 ring-offset-card", active && "ring-2 ring-foreground")}
                    style={{ background: color.value }}
                  >
                    {active && <Check className="size-4" />}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3 rounded-lg border p-3 text-[13px]">
              <span className="text-muted-foreground">Aperçu</span>
              <span className="rounded-md px-3 py-1.5 font-medium text-white" style={{ background: form.themeColor }}>Commander</span>
              <span className="font-semibold" style={{ color: form.themeColor }}>8,50 €</span>
            </div>
          </div>
        </div>
      </PanelCard>

      <PanelCard title="Prise de commande">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="maxOrdersPerSlot" label="Commandes maximum par créneau de 10 minutes" hint="Avec 5, au plus cinq clients peuvent commander pour 18 h 00, cinq autres pour 18 h 10, etc.">
            <NumberInput id="maxOrdersPerSlot" min={1} max={50} value={form.maxOrdersPerSlot} onChange={maxOrdersPerSlot => set({ maxOrdersPerSlot })} />
          </Field>
          <Field id="autoRefuseMinutes" label="Refus automatique si non validée (minutes)" hint="Passé ce délai, la commande est refusée, le client prévenu et remboursé s'il avait payé. 0 pour ne jamais refuser.">
            <NumberInput id="autoRefuseMinutes" min={0} max={120} value={form.autoRefuseMinutes} onChange={autoRefuseMinutes => set({ autoRefuseMinutes })} />
          </Field>
        </div>
      </PanelCard>

      <PanelCard title="Informations de l'entreprise" description="Imprimées sur les tickets et reprises dans les mentions légales">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="legalName" label="Raison sociale" className="sm:col-span-2"><Input {...text("legalName")} placeholder="SARL Mon Restaurant" /></Field>
          <Field id="siret" label="SIRET"><Input {...text("siret")} maxLength={17} placeholder="123 456 789 00010" /></Field>
          <Field id="tva" label="N° de TVA intracommunautaire"><Input {...text("tva")} placeholder="FR 12 345678901" /></Field>
        </div>
      </PanelCard>

      <SaveButton pending={save.isPending} disabled={!form.name.trim() || !colorOk} onClick={() => save.mutate(form)} />
    </div>
  );
}
