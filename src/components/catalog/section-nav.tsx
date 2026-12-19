"use client";
// Bar with the page sections (Documents, Spare parts...). It stays at the top of the screen while scrolling,
// a click goes to the section, and the section being read is highlighted. Content is not hidden,
// so Ctrl+F, printing and the Back button still work.
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export type SectionNavItem = { id: string; label: string; count?: number };

/** How many pixels from the top a section counts as "current" (bar height + a little room). */
const OFFSET = 96;

export function SectionNav({ items }: { items: SectionNavItem[] }) {
  const t = useT();
  const [active, setActive] = useState(items[0]?.id);
  // After a click on a section we briefly don't change the highlight while the page scrolls to it.
  const lockedUntil = useRef(0);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      if (Date.now() < lockedUntil.current) return;
      let current = items[0]?.id;
      for (const item of items) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= OFFSET) current = item.id;
      }
      // At the bottom of the page we highlight the last section, even when it is short.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        current = items.at(-1)?.id ?? current;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // A link to a section outside the bar (e.g. the "Spare parts" button above) also highlights that section.
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
      const id = link?.getAttribute("href")?.slice(1);
      if (id && items.some((item) => item.id === id)) {
        lockedUntil.current = Date.now() + 1000;
        setActive(id);
      }
    };
    update();
    document.addEventListener("click", onClick);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [items]);

  if (items.length === 0) return null;
  return (
    <nav
      aria-label={t("Page sections")}
      className="sticky top-0 z-20 -mx-1 overflow-x-auto rounded-xl border bg-card px-2 shadow-sm"
    >
      <ul className="flex min-w-max">
        {items.map((item) => {
          const on = item.id === active;
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                aria-current={on ? "location" : undefined}
                className={cn(
                  "flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-colors",
                  on ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
                {item.count !== undefined && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[11px] leading-5",
                      on ? "bg-accent text-orange-700" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {item.count}
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
