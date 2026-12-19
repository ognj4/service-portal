// List of all spare parts for users (/parts): filters from the URL and building links.
// Pure functions (no database), so they are easy to test.
import { cleanSearchText } from "@/lib/search-text";

/**
 * Search mode, always just one: by part category (tree drive > group > subgroup)
 * or by machine (brand, device category, device). Search text and status apply to both.
 */
export type PartSearchMode = "category" | "machine";

export type PartListFilters = {
  mode: PartSearchMode;
  q: string;
  brand?: string; // brand slug
  category?: string; // category ID (only with a brand)
  device?: string; // device ID
  group?: string; // part category ID (with subcategories)
  status?: "ACTIVE" | "DISCONTINUED";
  page: number;
};

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

/**
 * Filters from the URL. Unknown and empty values are ignored, as are filters of the other search mode.
 * Without `mode`: a brand or device in the URL (e.g. a link from a device page) means search by machine.
 */
export function parsePartListFilters(params: Params): PartListFilters {
  const status = first(params.status);
  const text = (key: string) => first(params[key]).trim().slice(0, 100) || undefined;
  const rawMode = first(params.mode);
  const mode: PartSearchMode =
    rawMode === "machine" || rawMode === "category" ? rawMode : text("brand") || text("device") ? "machine" : "category";
  const machine = mode === "machine";
  return {
    mode,
    q: cleanSearchText(params.q),
    brand: machine ? text("brand") : undefined,
    category: machine ? text("category") : undefined,
    device: machine ? text("device") : undefined,
    group: machine ? undefined : text("group"),
    status: status === "ACTIVE" || status === "DISCONTINUED" ? status : undefined,
    page: Math.max(1, Number.parseInt(first(params.page), 10) || 1),
  };
}

/**
 * List URL with changed filters. Page 1, empty values and the default mode
 * (by part category) are left out; "mode=machine" only when there is no brand or device. Changing the mode clears the other mode's filters.
 */
export function partListHref(filters: PartListFilters, changes: Partial<Record<keyof PartListFilters, string | number | undefined>> = {}): string {
  const mode = changes.mode ?? filters.mode;
  const switching = mode !== filters.mode;
  const merged: Record<string, string | number | undefined> = {
    q: filters.q || undefined,
    brand: filters.brand,
    category: filters.category,
    device: filters.device,
    group: filters.group,
    status: filters.status,
    page: undefined,
    ...(switching ? { brand: undefined, category: undefined, device: undefined, group: undefined } : {}),
    ...changes,
  };
  if (mode === "machine") merged.group = undefined;
  else merged.brand = merged.category = merged.device = undefined;
  // A brand or device in the URL already means search by machine.
  merged.mode = mode === "machine" && !merged.brand && !merged.device ? "machine" : undefined;
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value !== undefined && value !== "" && !(key === "page" && String(value) === "1")) next.set(key, String(value));
  }
  const query = next.toString();
  return query ? `/parts?${query}` : "/parts";
}
