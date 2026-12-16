import { useState } from "react";
import { Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { EuroInput, Field, NumberInput, SwitchField } from "@/components/Field";
import { PanelCard } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { euro } from "@/lib/format";
import { SaveButton, useSaveRestaurant, type Restaurant } from "./useSaveRestaurant";

export function DeliverySettings({ restaurant }: { restaurant: Restaurant }) {
  const save = useSaveRestaurant();
  const [locating, setLocating] = useState(false);
  const [form, setForm] = useState({
    deliveryEnabled: restaurant.deliveryEnabled,
    deliveryMaxKm: restaurant.deliveryMaxKm ?? 5,
    deliveryBasePrice: restaurant.deliveryBasePrice ?? 200,
    deliveryPricePerKm: restaurant.deliveryPricePerKm ?? 100,
    deliveryMinOrder: restaurant.deliveryMinOrder ?? 1000,
    restaurantLat: restaurant.restaurantLat ?? "",
    restaurantLng: restaurant.restaurantLng ?? "",
  });
  const set = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }));

  const locate = async () => {
    if (!restaurant.address) return void toast.error("Renseignez d'abord l'adresse du restaurant");
    setLocating(true);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(restaurant.address)}&format=json&limit=1`);
      const [place] = (await response.json()) as { lat: string; lon: string }[];
      if (!place) return void toast.error("Adresse introuvable : saisissez les coordonnées à la main");
      set({ restaurantLat: place.lat, restaurantLng: place.lon });
      toast.success("Restaurant localisé : pensez à enregistrer");
    } catch {
      toast.error("La localisation ne répond pas, réessayez plus tard");
    } finally {
      setLocating(false);
    }
  };

  return (
    <div className="space-y-4">
      <PanelCard>
        <SwitchField label="Livraison à domicile" hint="Vos clients choisissent entre le retrait et la livraison" checked={form.deliveryEnabled} onChange={deliveryEnabled => set({ deliveryEnabled })} />
      </PanelCard>

      {form.deliveryEnabled && (
        <>
          <PanelCard title="Zone et tarifs" description={`Pour une livraison à 3 km, votre client paie ${euro(form.deliveryBasePrice + 3 * form.deliveryPricePerKm)}`}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="deliveryMaxKm" label="Distance maximum (km)"><NumberInput id="deliveryMaxKm" min={1} max={100} value={form.deliveryMaxKm} onChange={deliveryMaxKm => set({ deliveryMaxKm })} /></Field>
              <Field id="deliveryMinOrder" label="Commande minimum"><EuroInput id="deliveryMinOrder" value={form.deliveryMinOrder} onChange={deliveryMinOrder => set({ deliveryMinOrder })} /></Field>
              <Field id="deliveryBasePrice" label="Frais fixes"><EuroInput id="deliveryBasePrice" value={form.deliveryBasePrice} onChange={deliveryBasePrice => set({ deliveryBasePrice })} /></Field>
              <Field id="deliveryPricePerKm" label="Prix par kilomètre"><EuroInput id="deliveryPricePerKm" value={form.deliveryPricePerKm} onChange={deliveryPricePerKm => set({ deliveryPricePerKm })} /></Field>
            </div>
          </PanelCard>
          <PanelCard
            title="Position du restaurant"
            description="Sert à calculer la distance de chaque livraison"
            action={<Button variant="outline" size="sm" onClick={locate} disabled={locating}>{locating ? <Loader2 className="animate-spin" /> : <MapPin />} Localiser depuis l'adresse</Button>}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="restaurantLat" label="Latitude"><Input id="restaurantLat" value={form.restaurantLat} onChange={e => set({ restaurantLat: e.target.value })} placeholder="48.8566" /></Field>
              <Field id="restaurantLng" label="Longitude"><Input id="restaurantLng" value={form.restaurantLng} onChange={e => set({ restaurantLng: e.target.value })} placeholder="2.3522" /></Field>
            </div>
          </PanelCard>
        </>
      )}

      <SaveButton pending={save.isPending} onClick={() => save.mutate(form)} />
    </div>
  );
}
