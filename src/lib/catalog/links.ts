// Čitljivi linkovi za uređaje i delove:
//   uređaj: /products/<brend>-<šifra artikla>-<naziv>, npr. /products/villager-vgb-2500-benzinski-generator
//   deo:    /parts/<šifra dela>-<naziv>, npr. /parts/12345-filter-ulja
// Zapis se nalazi po šifri (polje "slug", jedinstveno). Brend i naziv su tu samo da se link lakše
// pročita: kad se promene, stari link i dalje nađe isti zapis, a stranica preusmeri na novi link.
// Deo nema brend u linku jer isti deo odgovara uređajima više brendova.
import { slugify, SLUG_PATTERN } from "./slug";

export type PartLinkData = { slug: string; name: string };
export type ProductLinkData = PartLinkData & { brand: { slug: string } };
type LinkData = PartLinkData & { brand?: { slug: string } };

const join = (...parts: string[]) => parts.filter(Boolean).join("-");

/** Deo linka po kom se zapis nalazi: brend i šifra za uređaj, samo šifra za deo. */
function linkKey(item: LinkData): string {
  return join(item.brand?.slug ?? "", item.slug);
}

/** Ceo poslednji deo adrese, sa nazivom. */
export function linkName(item: LinkData): string {
  return join(linkKey(item), slugify(item.name));
}

export function productPath(product: ProductLinkData): string {
  return `/products/${linkName(product)}`;
}

export function partPath(part: PartLinkData): string {
  return `/parts/${linkName(part)}`;
}

/** Slug iz šifre: "VGB 2500/E" → "vgb-2500-e". Šifra bez slova i brojeva dobija "item". */
export function slugBase(code: string): string {
  return slugify(code) || "item";
}

/** Slobodni slugovi za nove šifre: kad je slug zauzet, dodaje se -2, -3... */
export function assignSlugs(bases: string[], taken: Set<string>): string[] {
  const used = new Set(taken);
  return bases.map((base) => {
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    return slug;
  });
}

// Slug je najviše 80 znakova plus dodati broj; duži delovi linka ne mogu biti šifra.
const MAX_KEY_LENGTH = 90;
const MAX_SEGMENTS = 40;

/**
 * Mogući slugovi u linku: svaki niz uzastopnih reči. Ne znamo gde se završava brend
 * i počinje naziv, pa bazu pitamo za sve i biramo najbolji pogodak (pickLinkMatch).
 */
export function linkKeyCandidates(param: string): string[] {
  const value = param.toLowerCase();
  if (!SLUG_PATTERN.test(value)) return [];
  const words = value.split("-").slice(0, MAX_SEGMENTS);
  const keys = new Set<string>();
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j <= words.length; j++) {
      const key = words.slice(i, j).join("-");
      if (key.length > MAX_KEY_LENGTH) break;
      keys.add(key);
    }
  }
  return [...keys];
}

/**
 * Najbolji zapis za link: prvo onaj čiji je link tačno ovaj, pa onaj čiji brend i šifra
 * počinju link (promenjen naziv), pa šifra najbliža početku (promenjen brend).
 */
export function pickLinkMatch<T extends LinkData>(param: string, items: T[]): T | null {
  const value = param.toLowerCase();
  const exact = items.find((item) => linkName(item) === value);
  if (exact) return exact;

  const startsWith = (key: string) => value === key || value.startsWith(`${key}-`);
  const prefixed = items
    .filter((item) => startsWith(linkKey(item)))
    .sort((a, b) => linkKey(b).length - linkKey(a).length);
  if (prefixed[0]) return prefixed[0];

  const padded = `-${value}-`;
  const found = items
    .map((item) => ({ item, at: padded.indexOf(`-${item.slug}-`) }))
    .filter((m) => m.at >= 0)
    .sort((a, b) => a.at - b.at || b.item.slug.length - a.item.slug.length);
  return found[0]?.item ?? null;
}

/** Query string iz searchParams stranice, da preusmerenje zadrži npr. ?rev=. */
export function queryString(searchParams: Record<string, string | string[] | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, v);
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}
