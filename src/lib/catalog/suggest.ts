// Predlozi dok korisnik kuca u polje za pretragu (padajući prozor ispod polja).
// Ovde su samo tipovi i pravila bez baze, pa ih koriste i server i browser.
import type { MessageKey } from "@/lib/i18n/translate";

/** Od koliko slova počinju predlozi. */
export const SUGGEST_MIN_LENGTH = 2;

/** "all": ceo portal (uređaji, dokumenti, servisne informacije, delovi); "parts": samo rezervni delovi. */
export type SuggestScope = "all" | "parts";

export type SuggestionKind = "product" | "document" | "service-info" | "part";

/** Naslov grupe u prozoru sa predlozima, redom kojim se grupe prikazuju. */
export const SUGGESTION_GROUPS = {
  product: "Devices",
  document: "Documents",
  "service-info": "Service info",
  part: "Spare parts",
} as const satisfies Record<SuggestionKind, MessageKey>;

export type Suggestion = {
  kind: SuggestionKind;
  href: string;
  title: string;
  /** Šifra: brend i šifra artikla za uređaj, vrsta za dokument, broj servisne informacije, šifra dela za deo. */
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

/**
 * "Fits: VGB 2500, VGB 3000 +2" za deo (ili "For: ..." za dokument, uz drugi natpis);
 * null kad nije vezan ni za jednu mašinu.
 */
export function fitsLabel(names: string[], more = false, label = "Fits", moreText = "more"): string | null {
  const unique = [...new Set(names)];
  if (unique.length === 0) return null;
  const shown = unique.slice(0, 2).join(", ");
  const rest = unique.length - 2;
  return `${label}: ${shown}${rest > 0 ? ` +${rest}${more ? "+" : ""}` : more ? ` +${moreText}` : ""}`;
}
