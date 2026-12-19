"use client";
// Longer text cut to a few lines, with "More" / "Less" when it doesn't fit.
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export function ExpandableText({ children, className }: { children: string; className?: string }) {
  const t = useT();
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (el) setOverflows(el.scrollHeight > el.clientHeight + 1);
  }, [children]);

  return (
    <div className={className}>
      <p ref={ref} className={cn("text-sm leading-relaxed whitespace-pre-line", !open && "line-clamp-3")}>
        {children}
      </p>
      {(overflows || open) && (
        <button type="button" onClick={() => setOpen(!open)} className="mt-1 text-sm font-medium text-primary hover:underline">
          {open ? t("Less") : t("More")}
        </button>
      )}
    </div>
  );
}
