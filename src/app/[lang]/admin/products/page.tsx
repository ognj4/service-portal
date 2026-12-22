// Device list: filter by brand and status, search by name, designation and article number, sorting and pages.
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { categoryPaths } from "./options";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PublishStatusBadge } from "@/components/admin/publish-status-badge";
import { RowActions } from "@/components/admin/row-actions";
import { ProductBulkActions, SelectPageCheckbox, SelectRowCheckbox } from "@/components/admin/product-bulk-actions";
import { deleteProductFromList } from "./actions";
import { normalizeProductFilter, productListWhere } from "@/lib/catalog/product-filter";
import { listHref, pageCountOf, readListParams, type SortOption } from "@/lib/admin/list";
import { HiddenFields, ListPagination, SortSelect } from "@/components/admin/list-controls";
import type { Prisma } from "@/generated/prisma/client";
import { getT, pageMetadata } from "@/lib/i18n/server";
import { Download, Search } from "lucide-react";

export const generateMetadata = () => pageMetadata("Products", "Admin");

const SORTS: SortOption<Prisma.ProductModelOrderByWithRelationInput[]>[] = [
  { value: "updated", label: "Recently updated", orderBy: [{ updatedAt: "desc" }] },
  { value: "newest", label: "Newest added", orderBy: [{ createdAt: "desc" }] },
  { value: "oldest", label: "Oldest added", orderBy: [{ createdAt: "asc" }] },
  { value: "name", label: "Name A–Z", orderBy: [{ name: "asc" }] },
  { value: "name-desc", label: "Name Z–A", orderBy: [{ name: "desc" }] },
  { value: "article", label: "Article no.", orderBy: [{ articleNumber: "asc" }] },
];

export default async function ProductsPage(props: PageProps<"/[lang]/admin/products">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Products")}</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/admin/images/bulk">{t("Bulk images")}</Link>
          </Button>
          <Button asChild>
            <Link href="/admin/products/new">{t("New product")}</Link>
          </Button>
        </div>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <ProductList searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function ProductList({ searchParams }: { searchParams: PageProps<"/[lang]/admin/products">["searchParams"] }) {
  const t = await getT();
  await requireAdmin();
  const params = await searchParams;
  const filter = normalizeProductFilter({ brandId: first(params.brand), status: first(params.status), q: first(params.q) });
  const { brandId = "", status, q = "" } = filter;
  const { page, pageSize, sort, skip, query } = readListParams((key) => first(params[key]), SORTS);
  const where = productListWhere(filter);

  const [brands, total, products, paths] = await Promise.all([
    db.brand.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    db.productModel.count({ where }),
    db.productModel.findMany({
      where,
      orderBy: [...sort.orderBy, { id: "asc" }],
      skip,
      take: pageSize,
      select: {
        id: true,
        name: true,
        modelDesignation: true,
        articleNumber: true,
        publishStatus: true,
        lifecycleStatus: true,
        createdAt: true,
        brand: { select: { name: true } },
        categoryLinks: { where: { isPrimary: true }, select: { categoryId: true } },
        _count: { select: { revisions: true } },
      },
    }),
    categoryPaths(),
  ]);
  const pageCount = pageCountOf(total, pageSize);

  const current = { brand: brandId || undefined, status, q: q || undefined, ...query };
  const href = (changes: Record<string, string | number | undefined>) => listHref("/admin/products", current, changes);

  const pill = (active: boolean) =>
    cn("rounded-md px-3 py-1.5 text-sm font-medium hover:bg-accent", active && "bg-accent");

  return (
    <>
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-1">
          <Link href={href({ brand: undefined })} className={pill(!brandId)}>
            {t("All brands")}
          </Link>
          {brands.map((brand) => (
            <Link key={brand.id} href={href({ brand: brand.id })} className={pill(brandId === brand.id)}>
              {brand.name}
            </Link>
          ))}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1">
            <Link href={href({ status: undefined })} className={pill(!status)}>
              {t("Any status")}
            </Link>
            {(["DRAFT", "PUBLISHED", "ARCHIVED"] as const).map((s) => (
              <Link key={s} href={href({ status: s })} className={pill(status === s)}>
                {s === "DRAFT" ? t("Draft") : s === "PUBLISHED" ? t("Published") : t("Archived")}
              </Link>
            ))}
          </div>
          <form action="/admin/products" className="flex gap-2">
            <HiddenFields values={current} omit={["q"]} />
            <label htmlFor="q" className="sr-only">
              {t("Search products")}
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder={t("Name, model, article no.")} className="sm:w-64" />
            <Button type="submit" variant="outline">
              <Search aria-hidden />
              {t("Search")}
            </Button>
          </form>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {total > 0 && (
            <Button variant="outline" size="sm" asChild>
              <a href={listHref("/admin/export", { for: "products", brand: current.brand, status, q: current.q }, {})}>
                <Download aria-hidden />
                {t("Export to Excel")}
              </a>
            </Button>
          )}
          <SortSelect action="/admin/products" value={sort.value} options={SORTS} hidden={current} />
        </div>
      </div>

      {products.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">{t("No products found.")}</p>
      ) : (
        <ProductBulkActions key={`${JSON.stringify(filter)}:${sort.value}:${pageSize}:${page}`} pageIds={products.map((p) => p.id)} total={total} filter={filter}>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="w-10 py-3 pl-4">
                    <SelectPageCheckbox />
                  </th>
                  <th className="px-4 py-3 font-medium">{t("Product")}</th>
                  <th className="px-4 py-3 font-medium">{t("Article no.")}</th>
                  <th className="px-4 py-3 font-medium">{t("Main category")}</th>
                  <th className="px-4 py-3 font-medium">{t("Revisions")}</th>
                  <th className="px-4 py-3 font-medium">{t("Status")}</th>
                  <th className="px-4 py-3 font-medium">{t("Added")}</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">{t("Actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {products.map((product) => (
                  <tr key={product.id} className="align-top">
                    <td className="py-3 pl-4">
                      <SelectRowCheckbox id={product.id} label={product.name} />
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/admin/products/${product.id}`} className="font-medium hover:underline">
                        {product.name}
                      </Link>
                      <div className="text-muted-foreground">
                        {product.brand.name} · {product.modelDesignation}
                        {product.lifecycleStatus === "DISCONTINUED" && ` · ${t("Discontinued")}`}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{product.articleNumber}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {paths.get(product.categoryLinks[0]?.categoryId ?? "") ?? "—"}
                    </td>
                    <td className="px-4 py-3">{product._count.revisions}</td>
                    <td className="px-4 py-3">
                      <PublishStatusBadge status={product.publishStatus} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{t.date(product.createdAt)}</td>
                    <td className="px-4 py-3">
                      <RowActions
                        editHref={`/admin/products/${product.id}/edit`}
                        deleteAction={deleteProductFromList.bind(null, product.id)}
                        confirmText={t("Delete {name} with all its revisions, images, drawings and parts list permanently? Documents stay. This cannot be undone.", { name: product.name })}
                        label={product.name}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ProductBulkActions>
      )}

      <ListPagination page={page} pageCount={pageCount} pageSize={pageSize} total={total} href={href} />
    </>
  );
}
