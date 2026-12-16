// Strelice za redosled prikaza: pomeri stavku za jedno mesto gore ili dole.
"use client";
// Svaka strelica je mala forma sa Server Action-om, pa radi i bez JavaScript-a.
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

export function MoveButtons({
  up,
  down,
  label,
}: {
  /** Akcija za pomeranje gore; bez nje (prva stavka) strelica je isključena. */
  up?: () => Promise<void>;
  down?: () => Promise<void>;
  label: string;
}) {
  const t = useT();
  return (
    <div className="flex gap-1">
      <form action={up}>
        <Button type="submit" variant="ghost" size="icon" className="size-7" disabled={!up} aria-label={t("Move {name} up", { name: label })} title={t("Move up")}>
          <ArrowUp />
        </Button>
      </form>
      <form action={down}>
        <Button type="submit" variant="ghost" size="icon" className="size-7" disabled={!down} aria-label={t("Move {name} down", { name: label })} title={t("Move down")}>
          <ArrowDown />
        </Button>
      </form>
    </div>
  );
}
