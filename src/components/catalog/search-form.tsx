// Polje za pretragu. Obična GET forma: rezultat je na /search?q=..., pa se link može poslati.
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SearchForm({ defaultValue, autoFocus }: { defaultValue?: string; autoFocus?: boolean }) {
  return (
    <form action="/search" role="search" className="flex w-full max-w-2xl gap-2">
      <label htmlFor="q" className="sr-only">
        Search
      </label>
      <Input
        id="q"
        name="q"
        type="search"
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        placeholder="Device name, model, article or part number"
        maxLength={100}
        className="h-10"
      />
      <Button type="submit" className="h-10">
        Search
      </Button>
    </form>
  );
}
