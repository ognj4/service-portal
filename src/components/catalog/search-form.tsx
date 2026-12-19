// Search box. A plain GET form: the result is at /search?q=..., so the link can be shared.
// While typing, suggestions from the whole portal show below the box, see SearchSuggest.
import { Button } from "@/components/ui/button";
import { SearchSuggest } from "@/components/catalog/search-suggest";
import { getT } from "@/lib/i18n/server";
import { Search } from "lucide-react";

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
        <Search aria-hidden />
        {t("Search")}
      </Button>
    </form>
  );
}
