import "server-only";
import { db } from "@/lib/db";
import { descendantIds } from "@/lib/catalog/category-tree";
import { partCategoryOptions } from "@/lib/parts/part-categories";
import { getT } from "@/lib/i18n/server";

/** Celo stablo kategorija delova (malo je, čita se odjednom). */
export function allPartCategories() {
  return db.partCategory.findMany({ select: { id: true, parentId: true, name: true, sortOrder: true, status: true } });
}

/**
 * Izbor kategorije sa celom putanjom ("Motorni > Filteri > Filteri vazduha").
 * `excludeId`: kategorija koja se menja, bez nje i njenih potomaka (ne sme pod samu sebe).
 */
export async function partCategorySelectOptions({ excludeId }: { excludeId?: string } = {}) {
  const [categories, t] = await Promise.all([allPartCategories(), getT()]);
  const excluded = excludeId ? descendantIds(categories, excludeId) : new Set<string>();
  return partCategoryOptions(categories)
    .filter((o) => !excluded.has(o.id))
    .map((o) => ({ id: o.id, label: o.label + (o.archived ? ` (${t("archived")})` : ""), leaf: o.leaf }));
}

/** Kategorija i sve njene podkategorije (za filter "deo u kategoriji"). */
export async function partCategoryBranch(categoryId: string | undefined): Promise<string[] | undefined> {
  if (!categoryId || categoryId === "none") return undefined;
  return [...descendantIds(await allPartCategories(), categoryId)];
}
