import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = {
  snacks: Array<{ slug: string; name: string }>;
  value: string;
  onChange: (slug: string) => void;
};

/** Choix du restaurant, affiché seulement quand l'installation en héberge plusieurs. */
export function RestaurantPicker({ snacks, value, onChange }: Props) {
  return (
    <div>
      <Label htmlFor="restaurant">Restaurant</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="restaurant">
          <SelectValue placeholder="Choisissez un restaurant" />
        </SelectTrigger>
        <SelectContent>
          {snacks.map(snack => (
            <SelectItem key={snack.slug} value={snack.slug}>
              {snack.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
