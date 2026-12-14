// Kategorije po brendovima: svaki brend ima svoje stablo (programi na vrhu, vrste proizvoda ispod).
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { flattenTree } from "@/lib/catalog/category-tree";
import { Button } from "@/components/ui/button";
import { RecordStatusBadge } from "@/components/admin/record-status-badge";
import { CategoryTree, type CategoryTreeRow } from "@/components/admin/category-tree";
import { moveCategory } from "./actions";

export const metadata: Metadata = { title: "Categories · Admin · Service Portal" };

export default function CategoriesPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Categories</h1>
        <p className="text-sm text-muted-foreground">
          Each brand has its own tree: programs at the top (e.g. Power tools), product types below them.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <CategoriesByBrand />
      </Suspense>
    </div>
  );
}

async function CategoriesByBrand() {
  await requireAdmin();
  const [brands, categories] = await Promise.all([
    db.brand.findMany({
      orderBy: [{ status: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, status: true },
    }),
    db.category.findMany({
      select: {
        id: true,
        parentId: true,
        brandId: true,
        name: true,
        slug: true,
        sortOrder: true,
        status: true,
        _count: { select: { children: true, productLinks: true } },
      },
    }),
  ]);

  if (brands.length === 0) {
    return (
      <p className="rounded-xl border p-8 text-center text-muted-foreground">
        Categories belong to a brand.{" "}
        <Link href="/admin/brands/new" className="font-medium text-foreground underline underline-offset-4">
          Add a brand
        </Link>{" "}
        first.
      </p>
    );
  }

  return (
    <div className="grid gap-8">
      {brands.map((brand) => {
        const rows = flattenTree(categories.filter((c) => c.brandId === brand.id));
        // Arhiviran brend bez kategorija nema šta da pokaže.
        if (brand.status === "ARCHIVED" && rows.length === 0) return null;
        return (
          <section key={brand.id} id={`brand-${brand.id}`} className="grid gap-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold">{brand.name}</h2>
                {brand.status === "ARCHIVED" && <RecordStatusBadge status={brand.status} />}
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href={`/admin/categories/new?brand=${brand.id}`}>+ Category</Link>
              </Button>
            </div>
            {rows.length === 0 ? (
              <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
                No categories for {brand.name} yet.
              </p>
            ) : (
              <CategoryTree rows={treeRows(rows)} />
            )}
          </section>
        );
      })}
    </div>
  );
}

type Row = ReturnType<typeof flattenTree<{
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  sortOrder: number;
  status: "ACTIVE" | "ARCHIVED";
  _count: { children: number; productLinks: number };
}>>[number];

/** Redovi za stablo, sa strelicama: prva stavka među braćom ne ide gore, poslednja ne ide dole. */
function treeRows(rows: Row[]): CategoryTreeRow[] {
  return rows.map((row) => {
    const siblings = rows.filter((r) => r.parentId === row.parentId);
    const index = siblings.findIndex((r) => r.id === row.id);
    return {
      id: row.id,
      parentId: row.parentId,
      name: row.name,
      slug: row.slug,
      depth: row.depth,
      status: row.status,
      childCount: row._count.children,
      productCount: row._count.productLinks,
      moveUp: index > 0 ? moveCategory.bind(null, row.id, "up") : undefined,
      moveDown: index < siblings.length - 1 ? moveCategory.bind(null, row.id, "down") : undefined,
    };
  });
}
