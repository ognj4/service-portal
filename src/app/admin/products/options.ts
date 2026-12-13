import "server-only";
import { db } from "@/lib/db";
import { flattenTree } from "@/lib/catalog/category-tree";
import type { CategoryOption } from "@/components/admin/product-form";

/** Brendovi i sve kategorije (po brendu, redom kao u stablu) za formu uređaja. */
export async function productFormOptions() {
  const [brands, categories] = await Promise.all([
    db.brand.findMany({
      orderBy: [{ status: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, status: true },
    }),
    db.category.findMany({
      select: { id: true, parentId: true, brandId: true, name: true, sortOrder: true, status: true },
    }),
  ]);
  const categoryOptions: CategoryOption[] = brands.flatMap((brand) =>
    flattenTree(categories.filter((c) => c.brandId === brand.id)).map((row) => ({
      id: row.id,
      brandId: brand.id,
      label: row.name + (row.status === "ARCHIVED" ? " (archived)" : ""),
      depth: row.depth,
    })),
  );
  return {
    brands: brands.map((b) => ({ id: b.id, label: b.name + (b.status === "ARCHIVED" ? " (archived)" : "") })),
    categories: categoryOptions,
  };
}

/** Putanja kategorije sa brendom: "Villager › Garden tools › Cultivators". */
export async function categoryPaths(): Promise<Map<string, string>> {
  const categories = await db.category.findMany({
    select: { id: true, parentId: true, name: true, sortOrder: true, brand: { select: { name: true } } },
  });
  const brandOf = new Map(categories.map((c) => [c.id, c.brand.name]));
  return new Map(
    flattenTree(categories).map((row) => [row.id, [brandOf.get(row.id), ...row.path].join(" › ")]),
  );
}
