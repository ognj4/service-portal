// Kategorije po brendovima: svaki brend ima svoje stablo (programi na vrhu, vrste proizvoda ispod).
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { flattenTree } from "@/lib/catalog/category-tree";
import { Button } from "@/components/ui/button";
import { RecordStatusBadge } from "@/components/admin/record-status-badge";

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
      select: { id: true, parentId: true, brandId: true, name: true, slug: true, sortOrder: true, status: true },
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
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-left text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Name</th>
                      <th className="px-4 py-3 font-medium">Address</th>
                      <th className="px-4 py-3 font-medium">Order</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rows.map((row) => (
                      <tr key={row.id} className={row.status === "ARCHIVED" ? "text-muted-foreground" : undefined}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2" style={{ paddingLeft: `${row.depth * 1.5}rem` }}>
                            {row.depth > 0 && (
                              <span className="text-muted-foreground" aria-hidden>
                                └
                              </span>
                            )}
                            <Link
                              href={`/admin/categories/${row.id}`}
                              className={row.depth === 0 ? "font-semibold hover:underline" : "hover:underline"}
                            >
                              {row.name}
                            </Link>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{row.slug}</td>
                        <td className="px-4 py-3">{row.sortOrder}</td>
                        <td className="px-4 py-3">
                          <RecordStatusBadge status={row.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/admin/categories/${row.id}/new`}
                            className="text-xs whitespace-nowrap text-muted-foreground hover:text-foreground hover:underline"
                          >
                            + Subcategory
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
