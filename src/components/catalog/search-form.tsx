// Polje za pretragu. Obična GET forma: rezultat je na /search?q=..., pa se link može poslati.
// Dok se kuca, ispod polja se vide predlozi iz celog portala, vidi SearchSuggest.
import { Button } from "@/components/ui/button";
import { SearchSuggest } from "@/components/catalog/search-suggest";

export function SearchForm({ defaultValue, autoFocus }: { defaultValue?: string; autoFocus?: boolean }) {
  return (
    <form action="/search" role="search" className="flex w-full max-w-2xl gap-2">
      <label htmlFor="q" className="sr-only">
        Search
      </label>
      <SearchSuggest
        scope="all"
        id="q"
        name="q"
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        placeholder="Device, document, service info, part or article number"
        maxLength={100}
        className="h-10 bg-card text-foreground"
      />
      <Button type="submit" className="h-10">
        Search
      </Button>
    </form>
  );
}
