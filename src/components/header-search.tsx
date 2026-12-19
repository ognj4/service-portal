"use client";
// Search in the header (every page except home and /search, which have a big search box).
// From lg width up the field with its search button is in the middle of the header; on narrower screens
// a magnifier icon opens a row with the field and button below the header. Suggestions while typing work the same as on the home page.
import { useState } from "react";
import { Search, X } from "lucide-react";
import { SearchSuggest } from "@/components/catalog/search-suggest";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const INPUT_CLASS =
  "h-9 rounded-r-none border-stone-700 bg-white/10 pl-9 text-stone-100 placeholder:text-stone-400 focus-visible:bg-white/15 dark:bg-white/10";

function SearchField({ id, autoFocus, className }: { id: string; autoFocus?: boolean; className?: string }) {
  const t = useT();
  return (
    <form action="/search" role="search" className={cn("flex", className)}>
      <label htmlFor={id} className="sr-only">
        {t("Search the portal")}
      </label>
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
        <SearchSuggest scope="all" id={id} name="q" placeholder={t("Search devices, documents and parts")} maxLength={100} autoFocus={autoFocus} className={INPUT_CLASS} />
      </div>
      <Button type="submit" size="sm" className="h-9 shrink-0 rounded-l-none px-3">
        <Search className="size-4" aria-hidden />
        <span className="sr-only sm:not-sr-only">{t("Search")}</span>
      </Button>
    </form>
  );
}

/** Field with the search button in the middle of the header, visible from lg width up. */
export function HeaderSearch() {
  return (
    <div className="hidden min-w-64 flex-1 justify-center lg:flex">
      <SearchField id="header-q" className="w-full max-w-md" />
    </div>
  );
}

/** Icon for narrower screens: opens a row with the field below the header. */
export function HeaderSearchToggle() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="ml-auto lg:hidden">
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
            // Esc in an empty field (or after closing the suggestions) closes the whole row.
            if (event.key === "Escape" && !event.defaultPrevented) setOpen(false);
          }}
        >
          <SearchField id="header-q-mobile" autoFocus className="mx-auto max-w-7xl" />
        </div>
      )}
    </div>
  );
}
