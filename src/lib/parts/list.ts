// Lista svih rezervnih delova za korisnike (/parts): filteri iz adrese i pravljenje linkova.
// Čiste funkcije (bez baze), da bi se lako testirale.

/**
 * Način pretrage, uvek samo jedan: po kategoriji dela (stablo pogon > grupa > podgrupa)
 * ili po mašini (brend, kategorija uređaja, uređaj). Pretraga i status važe za oba.
 */
export type PartSearchMode = "category" | "machine";

export type PartListFilters = {
  mode: PartSearchMode;
  q: string;
  brand?: string; // slug brenda
  category?: string; // ID kategorije (samo uz brend)
  device?: string; // ID uređaja
  group?: string; // ID kategorije dela (sa podkategorijama)
  status?: "ACTIVE" | "DISCONTINUED";
  page: number;
};

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

/**
 * Filteri iz adrese. Nepoznate i prazne vrednosti se ignorišu, kao i filteri drugog načina pretrage.
 * Bez `mode`: brend ili uređaj u adresi (npr. link sa stranice uređaja) znače pretragu po mašini.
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
    q: first(params.q).trim().slice(0, 100),
    brand: machine ? text("brand") : undefined,
    category: machine ? text("category") : undefined,
    device: machine ? text("device") : undefined,
    group: machine ? undefined : text("group"),
    status: status === "ACTIVE" || status === "DISCONTINUED" ? status : undefined,
    page: Math.max(1, Number.parseInt(first(params.page), 10) || 1),
  };
}

/**
 * Adresa liste sa izmenjenim filterima. Strana 1, prazne vrednosti i podrazumevani način
 * (po kategoriji dela) se ne pišu; "mode=machine" samo kad nema brenda ni uređaja. Promena načina briše filtere drugog načina.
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
  // Brend ili uređaj u adresi već znače pretragu po mašini.
  merged.mode = mode === "machine" && !merged.brand && !merged.device ? "machine" : undefined;
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value !== undefined && value !== "" && !(key === "page" && String(value) === "1")) next.set(key, String(value));
  }
  const query = next.toString();
  return query ? `/parts?${query}` : "/parts";
}
