// Mala oznaka statusa (npr. Active / Discontinued) u tonu portala: aktivno je narandžasto
// sa tačkom, ostalo sivo. Koristi se na stranici uređaja i dela.
import { cn } from "@/lib/utils";

export function StatusPill({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap normal-case tracking-normal",
        active ? "bg-accent text-orange-700" : "bg-muted text-muted-foreground",
      )}
    >
      {active && <span className="size-1.5 rounded-full bg-primary" aria-hidden />}
      {children}
    </span>
  );
}
