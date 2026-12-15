// Lista svih rezervnih delova za korisnike (/parts): filteri iz adrese i pravljenje linkova.
// Čiste funkcije (bez baze), da bi se lako testirale.

export type PartListFilters = {
  q: string;
  brand?: string; // slug brenda
  category?: string; // ID kategorije (samo uz brend)
  device?: string; // ID uređaja
  status?: "ACTIVE" | "DISCONTINUED";
  page: number;
};

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

/** Filteri iz adrese. Nepoznate i prazne vrednosti se ignorišu. */
export function parsePartListFilters(params: Params): PartListFilters {
  const status = first(params.status);
  const text = (key: string) => first(params[key]).trim().slice(0, 100) || undefined;
  return {
    q: first(params.q).trim().slice(0, 100),
    brand: text("brand"),
    category: text("category"),
    device: text("device"),
    status: status === "ACTIVE" || status === "DISCONTINUED" ? status : undefined,
    page: Math.max(1, Number.parseInt(first(params.page), 10) || 1),
  };
}

/** Adresa liste sa izmenjenim filterima. Strana 1 i prazne vrednosti se ne pišu. */
export function partListHref(filters: PartListFilters, changes: Partial<Record<keyof PartListFilters, string | number | undefined>> = {}): string {
  const merged: Record<string, string | number | undefined> = {
    q: filters.q || undefined,
    brand: filters.brand,
    category: filters.category,
    device: filters.device,
    status: filters.status,
    page: undefined,
    ...changes,
  };
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value !== undefined && value !== "" && !(key === "page" && String(value) === "1")) next.set(key, String(value));
  }
  const query = next.toString();
  return query ? `/parts?${query}` : "/parts";
}
