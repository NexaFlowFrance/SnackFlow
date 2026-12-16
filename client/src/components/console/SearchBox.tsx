import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

export function SearchBox({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="relative w-full sm:w-64">
      <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
      <Input value={value} onChange={e => onChange(e.target.value)} placeholder={label} aria-label={label} className="bg-card pl-9" />
    </div>
  );
}

/** Vrai si l'un des champs contient le texte cherché. */
export function contains(query: string, ...fields: (string | null | undefined)[]): boolean {
  const text = query.trim().toLowerCase();
  return !text || fields.some(field => field?.toLowerCase().includes(text));
}
