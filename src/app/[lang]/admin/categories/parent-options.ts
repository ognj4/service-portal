import "server-only";
import { db } from "@/lib/db";
import { descendantIds, flattenTree } from "@/lib/catalog/category-tree";

/** Brands for the "Brand" field (active first, archived with a label). */
export async function brandOptions() {
  const brands = await db.brand.findMany({
    orderBy: [{ status: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, status: true },
  });
  return brands.map((b) => ({ id: b.id, label: b.name + (b.status === "ARCHIVED" ? " (archived)" : "") }));
}

/**
 * Parent category picker in the form, with brand and full path ("Villager › Power tools › Drills").
 * `brandId` limits the choice to one brand. When editing an existing category,
 * we leave out the category itself and its children (it can't go under itself).
 */
export async function parentOptions({ brandId, excludeId }: { brandId?: string; excludeId?: string } = {}) {
  const [brands, categories] = await Promise.all([
    db.brand.findMany({
      where: brandId ? { id: brandId } : undefined,
      orderBy: [{ status: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    db.category.findMany({
      where: brandId ? { brandId } : undefined,
      select: { id: true, parentId: true, brandId: true, name: true, sortOrder: true, status: true },
    }),
  ]);
  const excluded = excludeId ? descendantIds(categories, excludeId) : new Set<string>();
  return brands.flatMap((brand) =>
    flattenTree(categories.filter((c) => c.brandId === brand.id))
      .filter((row) => !excluded.has(row.id))
      .map((row) => ({
        id: row.id,
        label: [brand.name, ...row.path].join(" › ") + (row.status === "ARCHIVED" ? " (archived)" : ""),
      })),
  );
}
