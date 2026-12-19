// Suggestions while the user types in the search box (dropdown under the box).
// Only types and rules without the database live here, so both the server and the browser use them.
import type { MessageKey } from "@/lib/i18n/translate";
import { cleanSearchText } from "@/lib/search-text";

/** Minimum number of characters before suggestions start. */
export const SUGGEST_MIN_LENGTH = 2;

/** "all": the whole portal (devices, documents, service info, parts); "parts": spare parts only. */
export type SuggestScope = "all" | "parts";

export type SuggestionKind = "product" | "document" | "service-info" | "part";

/** Group title in the suggestions dropdown, in the order the groups are shown. */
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
  /** Code: brand and item code for a device, type for a document, number for service info, part number for a part. */
  code: string;
  /** Shorter extra line, e.g. which machines the part fits. */
  detail: string | null;
  imageFileId: string | null;
};

export type SuggestResponse = { query: string; items: Suggestion[] };

export function parseSuggestScope(value: string | null): SuggestScope {
  return value === "parts" ? "parts" : "all";
}

/** Suggestion query: trimmed, at most 100 characters; a query that is too short is empty. */
export function suggestQuery(value: string | null): string {
  const q = cleanSearchText(value);
  return q.length >= SUGGEST_MIN_LENGTH ? q : "";
}

/** Merge lists without repeats (by id), in the given order. */
export function uniqueById<T extends { id: string }>(...lists: T[][]): T[] {
  const seen = new Set<string>();
  return lists.flat().filter((item) => !seen.has(item.id) && seen.add(item.id));
}

/**
 * "Fits: VGB 2500, VGB 3000 +2" for a part (or "For: ..." for a document, with a different label);
 * null when it isn't linked to any machine.
 */
export function fitsLabel(names: string[], more = false, label = "Fits", moreText = "more"): string | null {
  const unique = [...new Set(names)];
  if (unique.length === 0) return null;
  const shown = unique.slice(0, 2).join(", ");
  const rest = unique.length - 2;
  return `${label}: ${shown}${rest > 0 ? ` +${rest}${more ? "+" : ""}` : more ? ` +${moreText}` : ""}`;
}
