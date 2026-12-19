"use client";
// Phone button in the header and its menu, in the same style as the language button.
// The button shows a phone icon and the flag of the chosen country (and the number on very wide screens).
// The menu shows that country's number with a Call button, and below it the other countries to switch to.
// The choice is kept in a cookie for a year, so the server picks the same country next time.
// The menu is drawn in <body> (portal), so the header doesn't cut it off.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Phone } from "lucide-react";
import { CountryFlag } from "@/components/support/country-flag";
import { useT } from "@/lib/i18n/client";
import { telHref, type SupportPhone } from "@/lib/support-phones";
import { setSupportCountry } from "@/lib/support-phones-actions";
import { cn } from "@/lib/utils";

export type SupportPhoneOption = SupportPhone & { key: string; label: string };

const MENU_WIDTH = 288; // px, same as w-72

export function SupportPhoneMenu({ options, initialKey, className }: { options: SupportPhoneOption[]; initialKey: string; className?: string }) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [selectedKey, setSelectedKey] = useState(initialKey);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const callRef = useRef<HTMLAnchorElement>(null);
  const current = options.find((o) => o.key === selectedKey) ?? options[0];

  const close = useCallback((focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  }, []);

  // Under the button, aligned to its right edge, and never off screen.
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = Math.min(MENU_WIDTH, window.innerWidth - 16);
    const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
    setPosition({ top: rect.bottom + 8, left });
  }, [open]);

  // A click outside, scrolling the page or resizing the window closes the menu.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    };
    const onScroll = (event: Event) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      close(false);
    };
    const onResize = () => close(false);
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, close]);

  // When the menu opens, focus goes to the Call button.
  useEffect(() => {
    if (open && position) callRef.current?.focus();
  }, [open, position]);

  const choose = (key: string) => {
    setSelectedKey(key);
    void setSupportCountry(key);
    callRef.current?.focus();
  };

  const onMenuKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab" && !menuRef.current?.contains(document.activeElement)) {
      close(false);
    }
  };

  const others = options.filter((o) => o.key !== current.key);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={t("Support")}
        aria-label={`${t("Support")}: ${current.label}, ${current.phone}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        data-open={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-stone-700 px-2 text-sm font-medium text-stone-200 transition outline-none",
          "hover:border-stone-500 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40",
          "data-[open=true]:border-primary data-[open=true]:bg-white/10 data-[open=true]:text-white",
          className,
        )}
      >
        <Phone className="size-4 text-primary" aria-hidden />
        <CountryFlag country={current.country} className="hidden sm:block" />
        <span className="hidden tabular-nums 2xl:inline">{current.phone}</span>
        <ChevronDown className={cn("hidden size-3.5 opacity-70 transition-transform sm:block", open && "rotate-180")} aria-hidden />
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={menuRef}
            id={`${id}-menu`}
            role="dialog"
            aria-label={t("Technical support")}
            onKeyDown={onMenuKeyDown}
            style={{ top: position.top, left: position.left, width: Math.min(MENU_WIDTH, window.innerWidth - 16) }}
            className="surface-dark fixed z-50 overflow-hidden rounded-xl border border-stone-700 p-1.5 shadow-2xl shadow-black/40 ring-1 ring-black/20 animate-in fade-in-0 zoom-in-95 slide-in-from-top-1 duration-150"
          >
            <p className="flex items-center gap-1.5 px-2.5 pt-1.5 pb-2 text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
              <Phone className="size-3.5" aria-hidden />
              {t("Technical support")}
            </p>
            <div className="mx-1 mb-1.5 grid gap-2 rounded-lg border border-stone-700 bg-white/5 p-3">
              <span className="flex items-center gap-2 text-xs text-stone-400">
                <CountryFlag country={current.country} />
                {current.label}
              </span>
              <span className="text-lg font-semibold text-white tabular-nums">{current.phone}</span>
              <a
                ref={callRef}
                href={telHref(current.phone)}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-white/40"
              >
                <Phone className="size-4" aria-hidden />
                {t("Call")}
              </a>
            </div>
            {others.length > 0 && (
              <>
                <p className="px-2.5 pt-1 pb-1 text-[11px] font-semibold tracking-wider text-stone-400 uppercase">{t("Choose country")}</p>
                <ul className="grid">
                  {options.map((option) => {
                    const active = option.key === current.key;
                    return (
                      <li key={option.key}>
                        <button
                          type="button"
                          aria-pressed={active}
                          onClick={() => choose(option.key)}
                          className={cn(
                            "relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm transition outline-none",
                            "hover:bg-white/[0.07] focus-visible:bg-white/[0.07]",
                            active ? "text-white" : "text-stone-300 hover:text-white focus-visible:text-white",
                          )}
                        >
                          {active && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary" aria-hidden />}
                          <CountryFlag country={option.country} />
                          <span className={cn("min-w-0 flex-1 truncate", active && "font-medium")}>{option.label}</span>
                          <span className="text-xs text-stone-400 tabular-nums">{option.phone}</span>
                          <Check className={cn("size-3.5 text-primary", !active && "invisible")} aria-hidden />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <p className="px-2.5 pt-1.5 pb-1 text-[11px] text-stone-500">{t("Your choice is remembered on this device.")}</p>
              </>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
