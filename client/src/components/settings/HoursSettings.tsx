import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageLoader, PanelCard } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { trpc } from "@/lib/trpc";

const DAYS = [
  { value: 1, label: "Lundi" },
  { value: 2, label: "Mardi" },
  { value: 3, label: "Mercredi" },
  { value: 4, label: "Jeudi" },
  { value: 5, label: "Vendredi" },
  { value: 6, label: "Samedi" },
  { value: 0, label: "Dimanche" },
];
const SERVICES = [
  { label: "service du midi", openTime: "11:30", closeTime: "14:00" },
  { label: "service du soir", openTime: "18:30", closeTime: "22:00" },
];

/** Horaires d'ouverture : jusqu'à deux services par jour, enregistrés au fur et à mesure. */
export function HoursSettings() {
  const utils = trpc.useUtils();
  const { data: hours } = trpc.openingHours.listMine.useQuery();
  const options = {
    onSuccess: () => {
      utils.openingHours.invalidate();
      toast.success("Horaires enregistrés");
    },
    onError: (error: { message: string }) => {
      toast.error(error.message);
    },
  };
  const create = trpc.openingHours.create.useMutation(options);
  const update = trpc.openingHours.update.useMutation(options);
  const remove = trpc.openingHours.delete.useMutation(options);

  if (!hours) return <PageLoader />;

  return (
    <PanelCard title="Horaires d'ouverture" description="Vos clients ne peuvent commander que pour ces horaires. Les changements sont enregistrés aussitôt." bodyClassName="p-0 pt-4">
      <ul className="divide-y border-t">
        {DAYS.map(day => {
          const services = hours.filter(hour => hour.dayOfWeek === day.value).sort((a, b) => a.openTime.localeCompare(b.openTime));
          const next = SERVICES[services.length === 1 && services[0].openTime >= "16:00" ? 0 : services.length];
          return (
            <li key={day.value} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-start">
              <span className="w-28 shrink-0 text-sm font-medium sm:pt-2">{day.label}</span>
              <div className="min-w-0 flex-1 space-y-2">
                {services.length === 0 && <p className="text-[13px] text-muted-foreground sm:pt-2">Fermé</p>}
                {services.map(service => {
                  const time = (field: "openTime" | "closeTime", label: string) => (
                    <Input
                      // La valeur est envoyée à la sortie du champ, pas à chaque chiffre tapé
                      key={`${field}-${service[field]}`}
                      type="time"
                      aria-label={`${day.label}, ${label}`}
                      defaultValue={service[field]}
                      disabled={service.isClosed}
                      onBlur={e => e.target.value && e.target.value !== service[field] && update.mutate({ id: service.id, [field]: e.target.value })}
                      className="w-[4.75rem] px-2 tabular-nums sm:w-28 sm:px-3 max-sm:[&::-webkit-calendar-picker-indicator]:hidden"
                    />
                  );
                  return (
                    <div key={service.id} className="flex items-center gap-2">
                      {time("openTime", "ouverture")}
                      <span className="text-[13px] text-muted-foreground">à</span>
                      {time("closeTime", "fermeture")}
                      <Switch
                        className="ml-2"
                        checked={!service.isClosed}
                        onCheckedChange={open => update.mutate({ id: service.id, isClosed: !open })}
                        aria-label={`${day.label}, service ouvert`}
                      />
                      <span className="hidden w-12 text-[13px] text-muted-foreground sm:inline">{service.isClosed ? "Fermé" : "Ouvert"}</span>
                      <Button variant="ghost" size="icon" onClick={() => remove.mutate({ id: service.id })} aria-label={`Supprimer ce service du ${day.label.toLowerCase()}`}><Trash2 /></Button>
                    </div>
                  );
                })}
              </div>
              {next && services.length < 2 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 self-start"
                  disabled={create.isPending}
                  onClick={() => create.mutate({ dayOfWeek: day.value, openTime: next.openTime, closeTime: next.closeTime })}
                >
                  <Plus /> Ajouter le {next.label}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </PanelCard>
  );
}
