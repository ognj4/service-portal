// Kartica sa osnovnim podacima u dve kolone (oznaka iznad vrednosti): brend, model, šifra, EAN...
// Koristi se na stranici uređaja i dela.
import { cn } from "@/lib/utils";

export type InfoItem = { label: string; value: React.ReactNode; mono?: boolean };

export function InfoGrid({ items }: { items: InfoItem[] }) {
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-xl border">
      {items.map((item, index) => (
        <div
          key={item.label}
          className={cn(
            "grid min-w-0 gap-0.5 border-b px-4 py-2.5",
            index % 2 === 0 && "border-r",
            // Poslednji red nema donju liniju; neparan broj polja: poslednje ide preko cele širine.
            index >= items.length - (items.length % 2 === 0 ? 2 : 1) && "border-b-0",
            index === items.length - 1 && items.length % 2 === 1 && "col-span-2 border-r-0",
          )}
        >
          <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{item.label}</dt>
          <dd className={cn("truncate text-sm", item.mono && "font-mono")}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
