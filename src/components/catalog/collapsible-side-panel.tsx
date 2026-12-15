"use client";
// Bočni panel koji se skuplja u uzak stub. Stanje se pamti u kolačiću, pa server
// odmah prikaže panel onako kako ga je korisnik ostavio (bez treperenja).
import { useState } from "react";
import { ChevronRight, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RECENT_PANEL_COOKIE } from "@/lib/catalog/recent-panel";

export function CollapsibleSidePanel({
  title,
  defaultOpen,
  children,
}: {
  title: string;
  defaultOpen: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  function toggle(next: boolean) {
    setOpen(next);
    document.cookie = `${RECENT_PANEL_COOKIE}=${next ? "open" : "closed"}; path=/; max-age=31536000; samesite=lax`;
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => toggle(true)}
        aria-expanded={false}
        title={`Show ${title.toLowerCase()}`}
        className="flex w-11 flex-col items-center gap-3 rounded-xl border bg-card py-3 text-muted-foreground shadow-sm transition hover:border-primary hover:text-primary"
      >
        <History className="size-5" aria-hidden />
        <span className="rotate-180 text-xs font-medium [writing-mode:vertical-rl]">{title}</span>
      </button>
    );
  }

  return (
    <div className="flex max-h-[calc(100vh-2rem)] w-72 flex-col rounded-xl border bg-card shadow-sm">
      <div className="flex items-center gap-2 border-b py-1.5 pr-1.5 pl-3">
        <History className="size-4 text-muted-foreground" aria-hidden />
        <h2 className="flex-1 text-sm font-semibold">{title}</h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => toggle(false)}
          aria-expanded
          aria-label={`Hide ${title.toLowerCase()}`}
          title="Hide"
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
      {children}
    </div>
  );
}
