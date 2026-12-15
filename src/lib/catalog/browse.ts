// Pregled kataloga za korisnike: koje kategorije se vide i kako se putanja iz adrese
// (/brands/villager/garden-tools/cultivators) pretvara u kategorije. Čiste funkcije, lako se testiraju.
import type { RecordStatus } from "@/generated/prisma/enums";

export type BrowseCategory = {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  sortOrder: number;
  status: RecordStatus;
};

/**
 * Kategorije koje se prikazuju korisniku: one u kojima (ili ispod kojih) ima bar jedan
 * objavljen uređaj. Kategorija se ne vidi ako je ona ili neka iznad nje arhivirana.
 */
export function visibleCategoryIds(categories: BrowseCategory[], linkedCategoryIds: string[]): Set<string> {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const visible = new Set<string>();
  for (const id of new Set(linkedCategoryIds)) {
    const chain: string[] = [];
    let current = byId.get(id);
    let ok = true;
    while (current) {
      if (current.status !== "ACTIVE" || chain.includes(current.id)) {
        ok = false;
        break;
      }
      chain.push(current.id);
      if (!current.parentId) break;
      current = byId.get(current.parentId);
      if (!current) ok = false; // roditelj ne postoji: ne prikazujemo
    }
    if (ok) chain.forEach((c) => visible.add(c));
  }
  return visible;
}

/** Deca kategorije (ili vrh stabla za null) koja se vide, po sortOrder pa po nazivu. */
export function visibleChildren<T extends BrowseCategory>(
  categories: T[],
  parentId: string | null,
  visible: Set<string>,
): T[] {
  return categories
    .filter((c) => c.parentId === parentId && visible.has(c.id))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

/**
 * Broj različitih objavljenih uređaja u svakoj kategoriji, računajući i sve kategorije ispod nje.
 * Uređaj koji je u dve podkategorije iste grane broji se jednom.
 */
export function productCountByCategory(
  categories: Pick<BrowseCategory, "id" | "parentId">[],
  links: { categoryId: string; productModelId: string }[],
): Map<string, number> {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const products = new Map<string, Set<string>>();
  for (const link of links) {
    const seen = new Set<string>();
    let current = byId.get(link.categoryId);
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      let set = products.get(current.id);
      if (!set) products.set(current.id, (set = new Set()));
      set.add(link.productModelId);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
  }
  return new Map([...products].map(([id, set]) => [id, set.size]));
}

/**
 * Putanja slugova u lanac kategorija, od vrha nadole. Vraća null ako neki deo ne postoji
 * ili se ne vidi (pogrešna ili zastarela adresa).
 */
export function resolveCategoryPath<T extends BrowseCategory>(
  categories: T[],
  slugs: string[],
  visible: Set<string>,
): T[] | null {
  const chain: T[] = [];
  let parentId: string | null = null;
  for (const slug of slugs) {
    const next = categories.find((c) => c.parentId === parentId && c.slug === slug && visible.has(c.id));
    if (!next) return null;
    chain.push(next);
    parentId = next.id;
  }
  return chain;
}

/** Slugovi od vrha do kategorije, za link: ["garden-tools", "cultivators"]. */
export function categorySlugPath(categories: BrowseCategory[], categoryId: string): string[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const slugs: string[] = [];
  const seen = new Set<string>();
  let current = byId.get(categoryId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    slugs.unshift(current.slug);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return slugs;
}

export type SearchCandidate = {
  name: string;
  modelDesignation: string;
  articleNumber: string;
  ean: string | null;
};

/**
 * Redosled rezultata pretrage (manji broj je bolji): tačna šifra, model ili EAN prvo,
 * pa oni koji počinju upitom, pa ostali. Velika i mala slova se ne razlikuju.
 */
export function searchRank(candidate: SearchCandidate, query: string): number {
  return codeSearchRank([candidate.articleNumber, candidate.modelDesignation, candidate.ean], candidate.name, query);
}

/** Isto pravilo za bilo šta što ima šifre i naziv (npr. rezervni deo: šifra i OEM šifra). */
export function codeSearchRank(codeValues: (string | null)[], nameValue: string, query: string): number {
  const q = query.trim().toLowerCase();
  const codes = codeValues.map((v) => (v ?? "").toLowerCase()).filter(Boolean);
  const name = nameValue.toLowerCase();
  if (codes.includes(q)) return 0;
  if (name === q) return 1;
  if (codes.some((c) => c.startsWith(q))) return 2;
  if (name.startsWith(q)) return 3;
  return 4;
}
