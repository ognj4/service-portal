// Polje za pretragu. Obična GET forma: rezultat je na /search?q=..., pa se link može poslati.
// Dok se kuca, ispod polja se vide predlozi iz celog portala, vidi SearchSuggest.
import { Button } from "@/components/ui/button";
import { SearchSuggest } from "@/components/catalog/search-suggest";
import { getT } from "@/lib/i18n/server";

export async function SearchForm({ defaultValue, autoFocus }: { defaultValue?: string; autoFocus?: boolean }) {
  const t = await getT();
  return (
    <form action="/search" role="search" className="flex w-full max-w-2xl gap-2">
      <label htmlFor="q" className="sr-only">
        {t("Search")}
      </label>
      <SearchSuggest
        scope="all"
        id="q"
        name="q"
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        placeholder={t("Device, document, service info, part or article number")}
        maxLength={100}
        className="h-10 bg-card text-foreground"
      />
      <Button type="submit" className="h-10">
        {t("Search")}
      </Button>
    </form>
  );
}
