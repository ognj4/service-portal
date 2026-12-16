// Zajednička logika admin listi: broj strane, broj stavki po strani, sortiranje i linkovi koji čuvaju filtere.
import type { MessageKey } from "@/lib/i18n/translate";
export const PAGE_SIZES = [25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 50;

export type SortOption<T> = { value: string; label: MessageKey; orderBy: T };

type QueryValue = string | number | undefined;
export type ListQuery = Record<string, QueryValue>;

const toInt = (value: string) => Number.parseInt(value, 10);

/** Strana iz URL-a; sve što nije pozitivan ceo broj je prva strana. */
export function parsePage(value: string): number {
  const page = toInt(value);
  return Number.isFinite(page) && page > 0 ? page : 1;
}

/** Broj stavki po strani, samo iz dozvoljenog skupa. */
export function parsePageSize(value: string): number {
  const size = toInt(value);
  return (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_PAGE_SIZE;
}

/** Izabrano sortiranje; prva opcija je podrazumevana. */
export function pickSort<T>(options: readonly SortOption<T>[], value: string): SortOption<T> {
  return options.find((option) => option.value === value) ?? options[0];
}

/**
 * Parametri liste iz URL-a. `query` sadrži samo vrednosti koje nisu podrazumevane,
 * pa linkovi ostaju kratki (npr. bez `sort` kad je izabrano podrazumevano sortiranje).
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
 * Link na listu sa trenutnim filterima i izmenama. Svaka izmena vraća na prvu stranu,
 * osim ako izmena sama ne navodi `page`. Prazne vrednosti i `page=1` se izostavljaju.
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

/** Broj strana za dati ukupan broj stavki (najmanje 1). */
export function pageCountOf(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/**
 * Brojevi strana za prikaz: prva, poslednja i nekoliko oko trenutne; `null` je praznina (…).
 * Npr. strana 7 od 20 → 1 … 5 6 7 8 9 … 20.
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
