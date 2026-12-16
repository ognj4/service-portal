"use client";
// Traka sa odeljcima stranice (Documents, Spare parts...). Ostaje na vrhu ekrana dok se skroluje,
// klik vodi na odeljak, a označen je odeljak koji se trenutno čita. Sadržaj se ne sakriva,
// pa i dalje rade Ctrl+F, štampa i dugme Nazad.
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export type SectionNavItem = { id: string; label: string; count?: number };

/** Koliko piksela od vrha se odeljak smatra "trenutnim" (visina trake + malo vazduha). */
const OFFSET = 96;

export function SectionNav({ items }: { items: SectionNavItem[] }) {
  const t = useT();
  const [active, setActive] = useState(items[0]?.id);
  // Posle klika na odeljak kratko ne menjamo oznaku dok stranica skroluje do njega.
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
      // Na dnu stranice označavamo poslednji odeljak, i kad je kratak.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        current = items.at(-1)?.id ?? current;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // Link na odeljak i van trake (npr. dugme "Spare parts" gore) označava taj odeljak.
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
