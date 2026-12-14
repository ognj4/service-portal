// Strelice za redosled prikaza: pomeri stavku za jedno mesto gore ili dole.
// Svaka strelica je mala forma sa Server Action-om, pa radi i bez JavaScript-a.
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";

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
  return (
    <div className="flex gap-1">
      <form action={up}>
        <Button type="submit" variant="ghost" size="icon" className="size-7" disabled={!up} aria-label={`Move ${label} up`} title="Move up">
          <ArrowUp />
        </Button>
      </form>
      <form action={down}>
        <Button type="submit" variant="ghost" size="icon" className="size-7" disabled={!down} aria-label={`Move ${label} down`} title="Move down">
          <ArrowDown />
        </Button>
      </form>
    </div>
  );
}
