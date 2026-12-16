"use client";
// Traka sa dugmadima forme koja ostaje zalepljena za dno ekrana dok se forma vidi,
// pa ne moraš da skroluješ do kraja da bi sačuvao. Ctrl+S (Cmd+S na Macu) takođe čuva formu.
import { useEffect, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

export function FormActions({
  pending,
  submitLabel,
  pendingLabel,
  cancelHref,
  children,
}: {
  pending: boolean;
  submitLabel?: string;
  pendingLabel?: string;
  cancelHref?: string;
  /** Dodatna dugmad, npr. "Save & add next". */
  children?: React.ReactNode;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") return;
      const bar = ref.current;
      const form = bar?.closest("form");
      if (!bar || !form) return;
      // Na stranici sa više formi čuva se ona u kojoj je kursor; ako kursor nije ni u jednoj, prva.
      const active = document.activeElement;
      const focusedForm = active instanceof HTMLElement ? active.closest("form") : null;
      if (focusedForm ? focusedForm !== form : document.querySelector("[data-form-actions]") !== bar) return;
      event.preventDefault();
      if (!pending) form.requestSubmit();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pending]);

  return (
    <div
      ref={ref}
      data-form-actions
      className="sticky bottom-3 z-20 flex flex-wrap items-center gap-2 rounded-xl border bg-card/95 px-4 py-3 shadow-md backdrop-blur"
    >
      <Button type="submit" disabled={pending}>
        {pending ? (pendingLabel ?? t("Saving…")) : (submitLabel ?? t("Save"))}
      </Button>
      {children}
      {cancelHref && (
        <Button variant="outline" asChild>
          <Link href={cancelHref}>{t("Cancel")}</Link>
        </Button>
      )}
      <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">{t("Ctrl+S to save")}</span>
    </div>
  );
}
