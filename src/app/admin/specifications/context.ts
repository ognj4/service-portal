// Čitanje polja specifikacije za uređaj. Nije Server Action (nema "use server"),
// pa ga browser ne može pozvati direktno; koriste ga stranice i actions.ts.
import "server-only";
import { db } from "@/lib/db";
import { applicableDefinitions } from "@/lib/catalog/attributes";

/** Polja koja važe za reviziju (po kategorijama njenog uređaja), sa trenutnim vrednostima. */
export async function revisionSpecContext(productId: string) {
  const [product, categories] = await Promise.all([
    db.productModel.findUnique({
      where: { id: productId },
      select: { categoryLinks: { select: { categoryId: true, isPrimary: true } } },
    }),
    db.category.findMany({ select: { id: true, parentId: true } }),
  ]);
  if (!product) return null;
  // Glavna kategorija prva, da njena polja budu na vrhu.
  const categoryIds = [...product.categoryLinks]
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
    .map((l) => l.categoryId);
  const allIds = new Set(categoryIds);
  // Za upit su potrebni i roditelji.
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

