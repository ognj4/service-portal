// Spare part categories: one tree (drive type > group > subgroup), not tied to brands.
// Users see them only on the "All parts" page; on a device page parts are still grouped by drawing.
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { flattenTree } from "@/lib/catalog/category-tree";
import { rollupCounts } from "@/lib/parts/part-categories";
import { CategoryTree, type CategoryTreeRow } from "@/components/admin/category-tree";
import { Button } from "@/components/ui/button";
import { movePartCategory } from "./actions";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Part categories", "Admin");

export default async function PartCategoriesPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t("Part categories")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("Groups of spare parts for the All parts page: drive type, group and subgroup. On a device the parts stay listed by drawing.")}
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/admin/parts?category=none">{t("Parts without a category")}</Link>
        </Button>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <Tree />
      </Suspense>
    </div>
  );
}

async function Tree() {
  const t = await getT();
  await requireAdmin();
  const [categories, counts] = await Promise.all([
    db.partCategory.findMany({
      select: { id: true, parentId: true, name: true, sortOrder: true, status: true, _count: { select: { children: true } } },
    }),
    db.sparePart.groupBy({ by: ["partCategoryId"], where: { partCategoryId: { not: null } }, _count: { _all: true } }),
  ]);
  // Number of parts in the category, including subcategories.
  const totals = rollupCounts(categories, new Map(counts.map((c) => [c.partCategoryId!, c._count._all])));
  const rows = flattenTree(categories);

  const treeRows: CategoryTreeRow[] = rows.map((row) => {
    const siblings = rows.filter((r) => r.parentId === row.parentId);
    const index = siblings.findIndex((r) => r.id === row.id);
    return {
      id: row.id,
      parentId: row.parentId,
      name: row.name,
      depth: row.depth,
      status: row.status,
      childCount: row._count.children,
      productCount: totals.get(row.id) ?? 0,
      moveUp: index > 0 ? movePartCategory.bind(null, row.id, "up") : undefined,
      moveDown: index < siblings.length - 1 ? movePartCategory.bind(null, row.id, "down") : undefined,
    };
  });

  return (
    <CategoryTree
      brandName={t("All part categories")}
      brandArchived={false}
      newCategoryHref="/admin/part-categories/new"
      rows={treeRows}
      basePath="/admin/part-categories"
      countKey="{n} parts"
    />
  );
}
