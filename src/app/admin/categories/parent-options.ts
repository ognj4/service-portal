import "server-only";
import { db } from "@/lib/db";
import { descendantIds, flattenTree } from "@/lib/catalog/category-tree";

/** Brendovi za polje "Brand" (aktivni prvi, arhivirani sa oznakom). */
export async function brandOptions() {
  const brands = await db.brand.findMany({
    orderBy: [{ status: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, status: true },
  });
  return brands.map((b) => ({ id: b.id, label: b.name + (b.status === "ARCHIVED" ? " (archived)" : "") }));
}

/**
 * Izbor nadređene kategorije u formi, sa brendom i celom putanjom ("Villager › Power tools › Drills").
 * `brandId` ograničava izbor na jedan brend. Kad menjamo postojeću kategoriju,
 * izbacujemo nju samu i njene potomke (ne sme pod samu sebe).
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
