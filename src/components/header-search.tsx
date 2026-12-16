"use client";
// Pretraga u zaglavlju (sve strane osim početne i /search, koje imaju veliko polje).
// Na širokom ekranu (xl) polje je u sredini zaglavlja; na užem je ikonica lupe koja ispod
// zaglavlja otvori red sa poljem. Predlozi dok se kuca rade isto kao na početnoj.
import { useState } from "react";
import { Search, X } from "lucide-react";
import { SearchSuggest } from "@/components/catalog/search-suggest";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const INPUT_CLASS =
  "h-9 border-stone-700 bg-white/10 pl-9 text-stone-100 placeholder:text-stone-400 focus-visible:bg-white/15 dark:bg-white/10";

function SearchField({ id, autoFocus, className }: { id: string; autoFocus?: boolean; className?: string }) {
  const t = useT();
  return (
    <form action="/search" role="search" className={cn("relative", className)}>
      <label htmlFor={id} className="sr-only">
        {t("Search the portal")}
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
      <SearchSuggest scope="all" id={id} name="q" placeholder={t("Search devices, documents and parts")} maxLength={100} autoFocus={autoFocus} className={INPUT_CLASS} />
    </form>
  );
}

/** Polje u sredini zaglavlja, vidljivo od širine xl (ispod toga meni zauzme mesto). */
export function HeaderSearch() {
  return (
    <div className="hidden min-w-64 flex-1 justify-center xl:flex">
      <SearchField id="header-q" className="w-full max-w-md" />
    </div>
  );
}

/** Ikonica za uži ekran: otvara red sa poljem ispod zaglavlja. */
export function HeaderSearchToggle() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="ml-auto xl:hidden">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={open ? t("Close search") : t("Search")}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="text-stone-200 hover:bg-white/10 hover:text-white"
      >
        {open ? <X className="size-4" aria-hidden /> : <Search className="size-4" aria-hidden />}
      </Button>
      {open && (
        <div
          className="surface-dark absolute inset-x-0 top-full z-40 border-b border-black/40 px-4 py-3"
          onKeyDown={(event) => {
            // Esc u praznom polju (ili posle zatvaranja predloga) zatvara ceo red.
            if (event.key === "Escape" && !event.defaultPrevented) setOpen(false);
          }}
        >
          <SearchField id="header-q-mobile" autoFocus className="mx-auto max-w-7xl" />
        </div>
      )}
    </div>
  );
}
