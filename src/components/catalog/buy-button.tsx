"use client";
// Buying a part on a webshop, as one button with an arrow: "Buy" goes to the webshop of the viewer's country,
// and the arrow opens a list of all webshops (countries). If there is no link for the viewer's country,
// the button says "Other countries"; with no link at all a dash is shown.
// The list is "fixed" so a table with horizontal scroll doesn't cut it off.
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import type { ShopLink } from "@/lib/webshops/queries";

type Position = { top: number; right: number };

export function BuyButton({ links, className }: { links: ShopLink[]; className?: string }) {
  const t = useT();
  const [menu, setMenu] = useState<Position | null>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!anchorRef.current?.contains(target) && !menuRef.current?.contains(target)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, { capture: true, passive: true });
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  if (links.length === 0) return <span className="text-muted-foreground">—</span>;
  const own = links.find((l) => l.own);
  const hasMenu = links.length > (own ? 1 : 0);

  function toggle() {
    if (menu) return setMenu(null);
    const rect = anchorRef.current?.getBoundingClientRect();
    if (rect) setMenu({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
  }

  const segment = "inline-flex h-7 items-center gap-1 px-2.5 text-xs font-medium whitespace-nowrap transition-colors";
  return (
    <div
      ref={anchorRef}
      className={cn("inline-flex overflow-hidden rounded-md shadow-xs", !own && "border", className)}
      onClick={(e) => e.stopPropagation()}
    >
      {own ? (
        <a
          href={own.url}
          target="_blank"
          rel="noopener noreferrer"
          title={t("Buy on {shop}", { shop: own.webshop })}
          className={cn(segment, "bg-primary text-primary-foreground hover:bg-primary/90")}
        >
          {t("Buy")} <span className="opacity-80">{own.countries}</span>
        </a>
      ) : (
        <button type="button" onClick={toggle} className={cn(segment, "bg-card hover:bg-accent")}>
          {t("Other countries")}
        </button>
      )}
      {hasMenu && (
        <button
          type="button"
          onClick={toggle}
          aria-haspopup="menu"
          aria-expanded={!!menu}
          aria-label={t("Choose webshop")}
          className={cn(
            segment,
            "px-1.5",
            own ? "border-l border-white/40 bg-primary text-primary-foreground hover:bg-primary/90" : "border-l bg-card hover:bg-accent",
          )}
        >
          <ChevronDown className="size-3.5" />
        </button>
      )}
      {menu && (
        <ul
          ref={menuRef}
          role="menu"
          style={{ top: menu.top, right: menu.right }}
          className="fixed z-50 grid w-56 gap-0.5 rounded-lg border bg-popover p-1 text-left text-sm shadow-lg"
        >
          {links.map((link) => (
            <li key={link.webshop} role="none">
              <a
                role="menuitem"
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMenu(null)}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 hover:bg-accent",
                  link.own && "bg-accent/60",
                )}
              >
                <span className="truncate">{link.webshop}</span>
                <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                  {link.countries}
                  <ExternalLink className="size-3" aria-hidden />
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
