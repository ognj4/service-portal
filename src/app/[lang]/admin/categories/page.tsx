// Categories by brand: each brand has its own tree (programs at the top, product types below).
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { flattenTree } from "@/lib/catalog/category-tree";
import {
  CategoryTree,
  type CategoryTreeRow,
} from "@/components/admin/category-tree";
import { moveCategory } from "./actions";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Categories", "Admin");

export default async function CategoriesPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Categories")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Each brand has its own tree: programs at the top (e.g. Power tools), product types below them.")}
        </p>
      </div>
      <Suspense
        fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}
      >
        <CategoriesByBrand />
      </Suspense>
    </div>
  );
}

async function CategoriesByBrand() {
  const t = await getT();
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
        {t("Categories belong to a brand.")}{" "}
        <Link
          href="/admin/brands/new"
          className="font-medium text-foreground underline underline-offset-4"
        >
          {t("Add a brand")}
        </Link>
      </p>
    );
  }

  return (
    <div className="grid gap-8">
      {brands.map((brand) => {
        const rows = flattenTree(
          categories.filter((c) => c.brandId === brand.id),
        );
        // An archived brand with no categories has nothing to show.
        if (brand.status === "ARCHIVED" && rows.length === 0) return null;
        return (
          <div key={brand.id} id={`brand-${brand.id}`}>
            <CategoryTree
              brandName={brand.name}
              brandArchived={brand.status === "ARCHIVED"}
              newCategoryHref={`/admin/categories/new?brand=${brand.id}`}
              rows={treeRows(rows)}
            />
          </div>
        );
      })}
    </div>
  );
}

type Row = ReturnType<
  typeof flattenTree<{
    id: string;
    parentId: string | null;
    name: string;
    slug: string;
    sortOrder: number;
    status: "ACTIVE" | "ARCHIVED";
    _count: { children: number; productLinks: number };
  }>
>[number];

/** Rows for the tree, with arrows: the first item among siblings can't go up, the last can't go down. */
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
      moveDown:
        index < siblings.length - 1
          ? moveCategory.bind(null, row.id, "down")
          : undefined,
    };
  });
}
