// Readable links for devices and parts:
//   device: /products/<brand>-<article number>-<name>, e.g. /products/villager-vgb-2500-benzinski-generator
//   part:   /parts/<part number>-<name>, e.g. /parts/12345-filter-ulja
// A record is found by its code (the "slug" field, unique). Brand and name are there only to make the link
// easier to read: when they change, the old link still finds the same record and the page redirects to the new link.
// A part has no brand in its link because the same part can fit devices from several brands.
import { slugify, SLUG_PATTERN } from "./slug";

export type PartLinkData = { slug: string; name: string };
export type ProductLinkData = PartLinkData & { brand: { slug: string } };
type LinkData = PartLinkData & { brand?: { slug: string } };

const join = (...parts: string[]) => parts.filter(Boolean).join("-");

/** The part of the link used to find the record: brand and code for a device, only the code for a part. */
function linkKey(item: LinkData): string {
  return join(item.brand?.slug ?? "", item.slug);
}

/** The whole last segment of the URL, including the name. */
export function linkName(item: LinkData): string {
  return join(linkKey(item), slugify(item.name));
}

export function productPath(product: ProductLinkData): string {
  return `/products/${linkName(product)}`;
}

export function partPath(part: PartLinkData): string {
  return `/parts/${linkName(part)}`;
}

/** Slug from a code: "VGB 2500/E" → "vgb-2500-e". A code with no letters or digits becomes "item". */
export function slugBase(code: string): string {
  return slugify(code) || "item";
}

/** Free slugs for new codes: if a slug is taken, add -2, -3... */
export function assignSlugs(bases: string[], taken: Set<string>): string[] {
  const used = new Set(taken);
  return bases.map((base) => {
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    return slug;
  });
}

// A slug is at most 80 characters plus the added number, so longer link parts can't be a code.
const MAX_KEY_LENGTH = 90;
const MAX_SEGMENTS = 40;

/**
 * Possible slugs in the link: every run of consecutive words. We don't know where the brand ends
 * and the name starts, so we ask the database for all of them and pick the best match (pickLinkMatch).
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
 * Best record for a link: first the one whose link is exactly this one, then one whose brand and code
 * start the link (name changed), then the code closest to the start (brand changed).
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

/** Query string from the page searchParams, so a redirect keeps things like ?rev=. */
export function queryString(searchParams: Record<string, string | string[] | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, v);
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}
