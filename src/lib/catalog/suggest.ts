// Predlozi dok korisnik kuca u polje za pretragu (padajući prozor ispod polja).
// Ovde su samo tipovi i pravila bez baze, pa ih koriste i server i browser.

/** Od koliko slova počinju predlozi. */
export const SUGGEST_MIN_LENGTH = 2;

/** "all": uređaji i delovi (glavna pretraga); "parts": samo rezervni delovi. */
export type SuggestScope = "all" | "parts";

export type Suggestion = {
  kind: "product" | "part";
  href: string;
  title: string;
  /** Šifra: brend i šifra artikla za uređaj, šifra dela za deo. */
  code: string;
  /** Kraći dodatni red, npr. na koje mašine deo odgovara. */
  detail: string | null;
  imageFileId: string | null;
};

export type SuggestResponse = { query: string; items: Suggestion[] };

export function parseSuggestScope(value: string | null): SuggestScope {
  return value === "parts" ? "parts" : "all";
}

/** Upit za predloge: bez razmaka na krajevima, najviše 100 znakova; prekratak upit je prazan. */
export function suggestQuery(value: string | null): string {
  const q = (value ?? "").trim().slice(0, 100);
  return q.length >= SUGGEST_MIN_LENGTH ? q : "";
}

/** Spoji liste bez ponavljanja (po id), redom kojim su date. */
export function uniqueById<T extends { id: string }>(...lists: T[][]): T[] {
  const seen = new Set<string>();
  return lists.flat().filter((item) => !seen.has(item.id) && seen.add(item.id));
}

/** "Fits: VGB 2500, VGB 3000 +2" za deo; null kad nije vezan ni za jednu mašinu. */
export function fitsLabel(names: string[], more = false): string | null {
  const unique = [...new Set(names)];
  if (unique.length === 0) return null;
  const shown = unique.slice(0, 2).join(", ");
  const rest = unique.length - 2;
  return `Fits: ${shown}${rest > 0 ? ` +${rest}${more ? "+" : ""}` : more ? " +more" : ""}`;
}
