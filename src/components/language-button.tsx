"use client";
// Izbor jezika sajta u zaglavlju: RS / EN / SI.
// Dugme otvara mali meni u stilu portala (tamna podloga, narandžasti akcenat): oznaka zemlje,
// naziv jezika na tom jeziku i kvačica kod trenutnog. Izbor se pamti u kolačiću i na nalogu,
// pa se stranica ponovo učita na novom jeziku (adresa ostaje ista, proxy bira jezik po kolačiću).
// Meni se crta u <body> (portal), da ga ne odseče bočni panel (MobileMenu) u kome se dugme takođe nalazi.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Globe, Loader2 } from "lucide-react";
import { setLanguage } from "@/lib/i18n/actions";
import { useT } from "@/lib/i18n/client";
import { LOCALES, LOCALE_LABELS, LOCALE_NAMES, type Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

type Tone = "dark" | "light";

const TRIGGER_TONE: Record<Tone, string> = {
  dark: "border-stone-700 text-stone-200 hover:border-stone-500 hover:bg-white/10 hover:text-white focus-visible:ring-white/40 data-[open=true]:border-primary data-[open=true]:bg-white/10 data-[open=true]:text-white",
  light: "border-border bg-card text-foreground hover:bg-muted focus-visible:ring-ring/50 data-[open=true]:border-primary",
};

const MENU_WIDTH = 208; // px, isto kao w-52

export function LanguageButton({ className, tone = "dark" }: { className?: string; tone?: Tone }) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<Locale | null>(null);
  const [pending, startTransition] = useTransition();
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const close = useCallback((focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  }, []);

  // Meni stoji ispod dugmeta, poravnat po desnoj ivici (a ne izlazi van ekrana).
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const left = Math.min(Math.max(8, rect.right - MENU_WIDTH), window.innerWidth - MENU_WIDTH - 8);
    setPosition({ top: rect.bottom + 8, left });
  }, [open]);

  // Klik van menija, skrol ili promena veličine prozora zatvaraju meni.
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

  // Kad se meni otvori, fokus ide na trenutni jezik.
  useEffect(() => {
    if (!open || !position) return;
    itemRefs.current[LOCALES.indexOf(t.locale)]?.focus();
  }, [open, position, t.locale]);

  const choose = (locale: Locale) => {
    if (locale === t.locale) return close();
    setChosen(locale);
    startTransition(async () => {
      await setLanguage(locale);
      window.location.reload();
    });
  };

  const onMenuKeyDown = (event: KeyboardEvent) => {
    const items = itemRefs.current.filter(Boolean) as HTMLButtonElement[];
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const move = (index: number) => items[(index + items.length) % items.length]?.focus();
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move(current + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        move(current - 1);
        break;
      case "Home":
        event.preventDefault();
        move(0);
        break;
      case "End":
        event.preventDefault();
        move(items.length - 1);
        break;
      case "Escape":
        event.preventDefault();
        close();
        break;
      case "Tab":
        close(false);
        break;
    }
  };

  const busy = pending || chosen !== null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={t("Language")}
        aria-label={`${t("Language")}: ${LOCALE_NAMES[t.locale]}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        data-open={open}
        disabled={busy}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          "flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium transition outline-none focus-visible:ring-2 disabled:opacity-60",
          TRIGGER_TONE[tone],
          className,
        )}
      >
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Globe className="size-4" aria-hidden />}
        <span className="tracking-wide">{LOCALE_LABELS[t.locale]}</span>
        <ChevronDown className={cn("size-3.5 opacity-70 transition-transform", open && "rotate-180")} aria-hidden />
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={menuRef}
            id={`${id}-menu`}
            role="menu"
            aria-label={t("Language")}
            onKeyDown={onMenuKeyDown}
            style={{ top: position.top, left: position.left, width: MENU_WIDTH }}
            className="surface-dark fixed z-50 overflow-hidden rounded-xl border border-stone-700 p-1.5 shadow-2xl shadow-black/40 ring-1 ring-black/20 animate-in fade-in-0 zoom-in-95 slide-in-from-top-1 duration-150"
          >
            <p className="flex items-center gap-1.5 px-2.5 pt-1.5 pb-2 text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
              <Globe className="size-3.5" aria-hidden />
              {t("Language")}
            </p>
            <div className="mb-1 h-px bg-stone-800" aria-hidden />
            {LOCALES.map((locale, index) => {
              const active = locale === t.locale;
              const loading = chosen === locale;
              return (
                <button
                  key={locale}
                  ref={(el) => {
                    itemRefs.current[index] = el;
                  }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  lang={locale}
                  disabled={busy}
                  onClick={() => choose(locale)}
                  className={cn(
                    "group relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition outline-none",
                    "hover:bg-white/[0.07] focus-visible:bg-white/[0.07] disabled:cursor-wait",
                    active ? "text-white" : "text-stone-300 hover:text-white focus-visible:text-white",
                  )}
                >
                  {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary" aria-hidden />}
                  <span
                    className={cn(
                      "flex h-6 w-8 shrink-0 items-center justify-center rounded-md text-[11px] font-bold tracking-wide transition",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "border border-stone-700 bg-white/5 text-stone-300 group-hover:border-primary/60 group-hover:text-white group-focus-visible:border-primary/60",
                    )}
                  >
                    {LOCALE_LABELS[locale]}
                  </span>
                  <span className={cn("flex-1 truncate", active && "font-medium")}>{LOCALE_NAMES[locale]}</span>
                  {loading ? (
                    <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
                  ) : (
                    active && <Check className="size-4 text-primary" aria-hidden />
                  )}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
