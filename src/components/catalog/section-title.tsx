// Naslov odeljka sa ikonicom u boji, da se delovi stranice (dokumenti, delovi...) lako razlikuju.
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const COLORS = {
  orange: "bg-orange-100 text-orange-700",
  blue: "bg-blue-100 text-blue-700",
  green: "bg-emerald-100 text-emerald-700",
  violet: "bg-violet-100 text-violet-700",
  stone: "bg-stone-200 text-stone-700",
} as const;

export function SectionTitle({
  icon: Icon,
  color,
  children,
}: {
  icon: LucideIcon;
  color: keyof typeof COLORS;
  children: React.ReactNode;
}) {
  return (
    <h2 className="flex items-center gap-2.5 text-lg font-semibold">
      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", COLORS[color])} aria-hidden>
        <Icon className="size-4" />
      </span>
      <span>{children}</span>
    </h2>
  );
}
