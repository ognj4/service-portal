import "server-only";
import { db } from "@/lib/db";
import { descendantIds } from "@/lib/catalog/category-tree";
import { partCategoryOptions } from "@/lib/parts/part-categories";
import { getT } from "@/lib/i18n/server";

/** The whole part category tree (it is small, so it is read at once). */
export function allPartCategories() {
  return db.partCategory.findMany({ select: { id: true, parentId: true, name: true, sortOrder: true, status: true } });
}

/**
 * Category picker with the full path ("Engine > Filters > Air filters").
 * `excludeId`: the category being edited, left out together with its children (it can't go under itself).
 */
export async function partCategorySelectOptions({ excludeId }: { excludeId?: string } = {}) {
  const [categories, t] = await Promise.all([allPartCategories(), getT()]);
  const excluded = excludeId ? descendantIds(categories, excludeId) : new Set<string>();
  return partCategoryOptions(categories)
    .filter((o) => !excluded.has(o.id))
    .map((o) => ({ id: o.id, label: o.label + (o.archived ? ` (${t("archived")})` : ""), leaf: o.leaf }));
}

/** A category and all its subcategories (for the "part in category" filter). */
export async function partCategoryBranch(categoryId: string | undefined): Promise<string[] | undefined> {
  if (!categoryId || categoryId === "none") return undefined;
  return [...descendantIds(await allPartCategories(), categoryId)];
}
