// Naslov odeljka sa ikonicom (u narandžastom tonu portala), da se delovi stranice (dokumenti, delovi...) lako razlikuju.
// Opciono broj stavki pored naslova, npr. "Documents (4)".
import type { LucideIcon } from "lucide-react";

export function SectionTitle({
  icon: Icon,
  count,
  children,
}: {
  icon: LucideIcon;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <h2 className="flex items-center gap-2.5 text-lg font-semibold">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary" aria-hidden>
        <Icon className="size-4" />
      </span>
      <span>
        {children}
        {count !== undefined && <span className="ml-1.5 text-sm font-normal text-muted-foreground">({count})</span>}
      </span>
    </h2>
  );
}
