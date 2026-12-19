// Reads the spec fields for a device. Not a Server Action (no "use server"),
// so the browser can't call it directly; pages and actions.ts use it.
import "server-only";
import { db } from "@/lib/db";
import { applicableDefinitions } from "@/lib/catalog/attributes";

/** Spec fields that apply to the device (by its categories). */
export async function productSpecContext(productId: string) {
  const [product, categories] = await Promise.all([
    db.productModel.findUnique({
      where: { id: productId },
      select: { categoryLinks: { select: { categoryId: true, isPrimary: true } } },
    }),
    db.category.findMany({ select: { id: true, parentId: true } }),
  ]);
  if (!product) return null;
  // Main category first, so its fields are on top.
  const categoryIds = [...product.categoryLinks]
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
    .map((l) => l.categoryId);
  const allIds = new Set(categoryIds);
  // The query also needs the parents.
  const byId = new Map(categories.map((c) => [c.id, c]));
  for (const id of categoryIds) {
    let current = byId.get(id);
    while (current?.parentId && !allIds.has(current.parentId)) {
      allIds.add(current.parentId);
      current = byId.get(current.parentId);
    }
  }
  const definitions = await db.attributeDefinition.findMany({
    where: { categoryId: { in: [...allIds] } },
    include: { category: { select: { name: true } } },
  });
  return applicableDefinitions(categoryIds, categories, definitions);
}

