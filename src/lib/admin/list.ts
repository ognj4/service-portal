// Shared logic for admin lists: page number, items per page, sorting and links that keep the filters.
import type { MessageKey } from "@/lib/i18n/translate";
export const PAGE_SIZES = [25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 50;

export type SortOption<T> = { value: string; label: MessageKey; orderBy: T };

type QueryValue = string | number | undefined;
export type ListQuery = Record<string, QueryValue>;

const toInt = (value: string) => Number.parseInt(value, 10);

/** Page from the URL; anything that isn't a positive whole number is the first page. */
export function parsePage(value: string): number {
  const page = toInt(value);
  return Number.isFinite(page) && page > 0 ? page : 1;
}

/** Items per page, only from the allowed set. */
export function parsePageSize(value: string): number {
  const size = toInt(value);
  return (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_PAGE_SIZE;
}

/** Chosen sorting; the first option is the default. */
export function pickSort<T>(options: readonly SortOption<T>[], value: string): SortOption<T> {
  return options.find((option) => option.value === value) ?? options[0];
}

/**
 * List parameters from the URL. `query` holds only values that are not the default,
 * so links stay short (e.g. no `sort` when the default sorting is chosen).
 */
export function readListParams<T>(
  get: (key: string) => string,
  sortOptions: readonly SortOption<T>[],
): { page: number; pageSize: number; sort: SortOption<T>; skip: number; query: ListQuery } {
  const page = parsePage(get("page"));
  const pageSize = parsePageSize(get("size"));
  const sort = pickSort(sortOptions, get("sort"));
  return {
    page,
    pageSize,
    sort,
    skip: (page - 1) * pageSize,
    query: {
      sort: sort === sortOptions[0] ? undefined : sort.value,
      size: pageSize === DEFAULT_PAGE_SIZE ? undefined : pageSize,
    },
  };
}

/**
 * Link to the list with the current filters and changes. Every change goes back to the first page,
 * unless the change itself sets `page`. Empty values and `page=1` are left out.
 */
export function listHref(base: string, current: ListQuery, changes: ListQuery = {}): string {
  const merged: ListQuery = { ...current, page: undefined, ...changes };
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined || value === "") continue;
    if (key === "page" && String(value) === "1") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${base}?${query}` : base;
}

/** Number of pages for a total number of items (at least 1). */
export function pageCountOf(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/**
 * Page numbers to show: first, last and a few around the current one; `null` is a gap (…).
 * E.g. page 7 of 20 → 1 … 5 6 7 8 9 … 20.
 */
export function pageWindow(page: number, pageCount: number, radius = 2): (number | null)[] {
  const current = Math.min(Math.max(1, page), pageCount);
  const pages = new Set<number>([1, pageCount]);
  for (let p = current - radius; p <= current + radius; p++) if (p >= 1 && p <= pageCount) pages.add(p);
  const sorted = [...pages].sort((a, b) => a - b);
  const result: (number | null)[] = [];
  for (const p of sorted) {
    const prev = result.at(-1);
    if (typeof prev === "number" && p - prev === 2) result.push(prev + 1);
    else if (typeof prev === "number" && p - prev > 2) result.push(null);
    result.push(p);
  }
  return result;
}
