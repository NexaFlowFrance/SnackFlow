import { useState, type ComponentProps, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** Champ de formulaire : libellé, saisie et aide. */
export function Field({ id, label, hint, className, children }: { id: string; label: ReactNode; hint?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Réglage oui/non : explication à gauche, interrupteur à droite. */
export function SwitchField({ label, hint, checked, onChange, className }: { label: string; hint?: ReactNode; checked: boolean; onChange: (checked: boolean) => void; className?: string }) {
  return (
    <label className={cn("flex cursor-pointer items-center justify-between gap-4", className)}>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-[13px] text-muted-foreground">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

type NumberInputProps = Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type"> & { value: number; onChange: (value: number) => void };

/** Nombre entier. Le champ peut rester vide pendant la saisie. */
export function NumberInput({ value, onChange, min = 0, max, ...props }: NumberInputProps) {
  const [text, setText] = useState(String(value));
  const commit = () => {
    const number = Math.min(Number(max ?? Infinity), Math.max(Number(min), Math.round(Number(text)) || 0));
    setText(String(number));
    onChange(number);
  };
  return (
    <Input
      {...props}
      type="number"
      min={min}
      max={max}
      value={text}
      onChange={e => {
        setText(e.target.value);
        const number = Number(e.target.value);
        if (e.target.value && Number.isInteger(number)) onChange(number);
      }}
      onBlur={commit}
    />
  );
}

/** « 8,50 » ou « 8.50 » → 850 centimes ; null si la saisie n'est pas un montant. */
export function parseEuros(text: string): number | null {
  const amount = Number(text.replace(/[\s€]/g, "").replace(",", "."));
  return text.trim() && Number.isFinite(amount) ? Math.round(amount * 100) : null;
}

export const eurosText = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/** Montant saisi en euros, conservé en centimes. Accepte la virgule et le point. */
export function EuroInput({ value, onChange, ...props }: Omit<NumberInputProps, "min" | "max">) {
  const [text, setText] = useState(eurosText(value));
  return (
    <div className="relative">
      <Input
        {...props}
        inputMode="decimal"
        value={text}
        onChange={e => {
          setText(e.target.value);
          const cents = parseEuros(e.target.value);
          if (cents !== null) onChange(cents);
        }}
        onBlur={() => {
          const cents = parseEuros(text) ?? 0;
          setText(eurosText(cents));
          onChange(cents);
        }}
        className={cn("pr-8", props.className)}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">€</span>
    </div>
  );
}
