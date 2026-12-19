"use client";
// Filters on phones: a "Filters" button opens a panel. On wider screens the panel is always visible (side column).
import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

export function FilterDrawer({ active, children }: { active: number; children: React.ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="grid content-start gap-3">
      <Button type="button" variant="outline" className="justify-start lg:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>
        <SlidersHorizontal aria-hidden />
        {t("Filters")}
        {active > 0 && (
          <span className="ml-auto rounded-full bg-primary px-2 text-xs font-medium text-primary-foreground">{active}</span>
        )}
      </Button>
      <div className={cn(open ? "block" : "hidden", "lg:block")}>{children}</div>
    </div>
  );
}
