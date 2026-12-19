// Catalog browsing: which categories are visible and how the path from the URL
// (/brands/villager/garden-tools/cultivators) turns into categories. Plain functions, easy to test.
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
 * Categories shown to the viewer: those with at least one published device in them (or below them).
 * A category is hidden if it or any category above it is archived.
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
      if (!current) ok = false; // parent doesn't exist: not shown
    }
    if (ok) chain.forEach((c) => visible.add(c));
  }
  return visible;
}

/** Visible children of a category (or the top of the tree for null), by sortOrder then name. */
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
 * Number of different published devices in each category, including all categories below it.
 * A device in two subcategories of the same branch is counted once.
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
 * Slug path to a chain of categories, from the top down. Returns null if a part doesn't exist
 * or isn't visible (wrong or outdated URL).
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

/** Slugs from the top to the category, for a link: ["garden-tools", "cultivators"]. */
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
 * Order of search results (lower is better): exact code, model or EAN first,
 * then those that start with the query, then the rest. Letter case doesn't matter.
 */
export function searchRank(candidate: SearchCandidate, query: string): number {
  return codeSearchRank([candidate.articleNumber, candidate.modelDesignation, candidate.ean], candidate.name, query);
}

/** Same rule for anything with codes and a name (e.g. a spare part: part number and OEM number). */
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
