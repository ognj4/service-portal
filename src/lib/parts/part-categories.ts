// Spare part categories (PartCategory tree: drive > group > subgroup).
// The whole tree is small (a few hundred rows), so it's read at once and built here.
// Pure functions (no database), so they are easy to test.
import * as z from "zod";
import { descendantIds, flattenTree, type FlatCategory } from "@/lib/catalog/category-tree";
import { translationKeys, translationShape } from "@/lib/i18n/translation-fields";

export type PartCategoryNode = FlatCategory & {
  status: "ACTIVE" | "ARCHIVED";
  nameEn?: string | null;
  nameSl?: string | null;
};

/** Separator in a category path, for display and for Excel import ("Motorni > Filteri > Filteri vazduha"). */
export const PATH_SEPARATOR = " > ";

/** Categories users can see: active, excluding those under an archived category. */
export function visiblePartCategories<T extends PartCategoryNode>(categories: T[]): T[] {
  const hidden = new Set<string>();
  for (const category of categories) {
    if (category.status === "ARCHIVED") for (const id of descendantIds(categories, category.id)) hidden.add(id);
  }
  return categories.filter((c) => !hidden.has(c.id));
}

/** Category options in the form and bulk action: the full path, in tree order. */
export function partCategoryOptions<T extends PartCategoryNode>(categories: T[]): { id: string; label: string; depth: number; leaf: boolean; archived: boolean }[] {
  const withChildren = new Set(categories.map((c) => c.parentId).filter(Boolean));
  const visible = new Set(visiblePartCategories(categories).map((c) => c.id));
  return flattenTree(categories).map((row) => ({
    id: row.id,
    label: row.path.join(PATH_SEPARATOR),
    depth: row.depth,
    leaf: !withChildren.has(row.id),
    archived: !visible.has(row.id),
  }));
}

/** Category path ("Motorni > Filteri > Filteri vazduha"), or null if the category doesn't exist. */
export function partCategoryPath(categories: FlatCategory[], id: string | null | undefined): string | null {
  if (!id) return null;
  const byId = new Map(categories.map((c) => [c.id, c]));
  const names: string[] = [];
  let current = byId.get(id);
  while (current && names.length < 20) {
    names.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return names.length ? names.join(PATH_SEPARATOR) : null;
}

/**
 * Number of parts per category, including parts in all subcategories.
 * `direct`: number of parts that have exactly this category set.
 */
export function rollupCounts(categories: FlatCategory[], direct: Map<string, number>): Map<string, number> {
  const parentOf = new Map(categories.map((c) => [c.id, c.parentId]));
  const totals = new Map<string, number>();
  for (const [id, count] of direct) {
    let current: string | null | undefined = id;
    const seen = new Set<string>();
    while (current && parentOf.has(current) && !seen.has(current)) {
      seen.add(current);
      totals.set(current, (totals.get(current) ?? 0) + count);
      current = parentOf.get(current);
    }
  }
  return totals;
}

const lower = (value: string) => value.trim().toLocaleLowerCase("sr");

const matches = (category: PartCategoryNode, value: string) =>
  [category.name, category.nameEn, category.nameSl].some((n) => !!n && lower(n) === lower(value));

/**
 * Category from text (Excel import). Accepts the full path ("Motorni > Filteri > Filteri vazduha")
 * or just the name, if it's unique in the tree. The name can also be the English or Slovenian translation.
 */
export function findPartCategory<T extends PartCategoryNode>(categories: T[], value: string): { category: T } | { error: string } {
  const parts = value
    .split(">")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return { error: "Part category is empty." };

  if (parts.length === 1) {
    const found = categories.filter((c) => matches(c, parts[0]));
    if (found.length === 1) return { category: found[0] };
    if (found.length > 1) {
      const paths = found.map((c) => partCategoryPath(categories, c.id)).join("; ");
      return { error: `Part category "${parts[0]}" is in more than one place (${paths}). Write the whole path.` };
    }
    return { error: `Part category "${parts[0]}" not found. Add it in Admin > Part categories first.` };
  }

  let parentId: string | null = null;
  let found: T | undefined;
  for (const part of parts) {
    found = categories.find((c) => c.parentId === parentId && matches(c, part));
    if (!found) return { error: `Part category "${parts.join(PATH_SEPARATOR)}" not found. Add it in Admin > Part categories first.` };
    parentId = found.id;
  }
  return { category: found! };
}

// --- Part category form ----------------------------------------------------

export const PartCategorySchema = z.object({
  name: z.string().trim().min(1, { error: "Name is required." }).max(100, { error: "Name is too long." }),
  parentId: z
    .string()
    .trim()
    .transform((value) => value || null),
  sortOrder: z.coerce
    .number({ error: "Enter a whole number." })
    .int({ error: "Enter a whole number." })
    .min(0, { error: "Use 0 or more." })
    .max(100000, { error: "Number is too large." }),
  ...translationShape({ name: 100 }),
});

export const PART_CATEGORY_FIELDS = ["name", "parentId", "sortOrder", ...translationKeys(["name"] as const)] as const;
