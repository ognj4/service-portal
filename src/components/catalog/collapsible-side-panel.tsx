"use client";
// Side panel that collapses into a narrow strip. Every page opens it collapsed (more room for content);
// the user expands it with a click when needed.
import { useState } from "react";
import { ChevronRight, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

export function CollapsibleSidePanel({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(defaultOpen);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={false}
        title={t("Show: {name}", { name: title })}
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
          onClick={() => setOpen(false)}
          aria-expanded
          aria-label={t("Hide: {name}", { name: title })}
          title={t("Hide")}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
      {children}
    </div>
  );
}
