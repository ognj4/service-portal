// All spare parts: search by part number, name and OEM number (OEM only for employees,
// technicians and admins) and a status filter, plus one of two modes (tabs, never both at once):
//   - by part category: tree on the left (drive > group > subgroup) with part counts,
//   - by machine: brand, device category and the device the part fits.
// Archived parts are hidden. Each part has buttons to the webshops of all countries.
import { Suspense } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { AutoSubmitSelect } from "@/components/catalog/auto-submit-select";
import { FilterForm } from "@/components/catalog/filter-form";
import { FramedImage } from "@/components/framed-image";
import { PartStatusBadge } from "@/components/admin/part-status-badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SearchSuggest } from "@/components/catalog/search-suggest";
import { getViewer } from "@/lib/auth/dal";
import { canSeeInternal } from "@/lib/auth/roles";
import { contentDb as db } from "@/lib/db";
import { brandCatalog, publicBrands, PUBLIC_PRODUCT } from "@/lib/catalog/queries";
import { parsePartListFilters, partListHref, type PartListFilters } from "@/lib/parts/list";
import type { Prisma } from "@/generated/prisma/client";
import { PRODUCT_LINK } from "@/lib/catalog/link-lookup";
import { partPath, productPath } from "@/lib/catalog/links";
import { getT, pageMetadata } from "@/lib/i18n/server";
import { db as baseDb } from "@/lib/db";
import { flattenTree, descendantIds } from "@/lib/catalog/category-tree";
import { rollupCounts, visiblePartCategories } from "@/lib/parts/part-categories";
import { PartCategoryNav } from "@/components/catalog/part-category-nav";
import { ShopButtons } from "@/components/catalog/shop-buttons";
import { shopLinksForParts } from "@/lib/webshops/queries";
import { marketCountry } from "@/lib/i18n/config";
import { textContains } from "@/lib/search-text";
import { SlidersHorizontal } from "lucide-react";

export const generateMetadata = () => pageMetadata("Spare parts");

const PAGE_SIZE = 50;

// The page content keeps its usual width; the category tree is a sidebar on the left, outside the content.
const MAIN_CLASS = "mx-auto grid w-full min-w-0 max-w-7xl content-start gap-6 px-4 py-8";

type Props = PageProps<"/[lang]/parts">;

export default async function PartsPage(props: Props) {
  const t = await getT();
  const heading = (
    <>
      <Breadcrumbs items={[{ label: t("Home"), href: "/" }, { label: t("Spare parts") }]} />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Spare parts")}</h1>
        <p className="text-sm text-muted-foreground">{t("All spare parts. Search by part category or by the machine they fit.")}</p>
      </div>
    </>
  );
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <Suspense
        fallback={
          <main className={MAIN_CLASS}>
            {heading}
            <p className="text-sm text-muted-foreground">{t("Loading…")}</p>
          </main>
        }
      >
        <Results searchParams={props.searchParams} heading={heading} />
      </Suspense>
    </div>
  );
}

/** The part fits the devices in the filter: it is in their parts list. */
function fitsProducts(productModel: Prisma.ProductModelWhereInput): Prisma.SparePartWhereInput {
  return { productParts: { some: { productModel } } };
}

async function Results({ searchParams, heading }: { searchParams: Props["searchParams"]; heading: React.ReactNode }) {
  const [{ user, role }, t] = await Promise.all([getViewer(), getT()]);
  // Users and visitors don't see OEM numbers: they are not searched and not loaded.
  const showOem = canSeeInternal(role);
  const filters: PartListFilters = parsePartListFilters(await searchParams);

  // A device in the URL without a brand (e.g. a link from a device page): the brand comes from the device.
  const linkedDevice = filters.device
    ? await db.productModel.findFirst({
        where: { id: filters.device, ...PUBLIC_PRODUCT },
        select: { id: true, brandId: true, brand: { select: { slug: true } } },
      })
    : null;
  const brandSlug = filters.brand ?? linkedDevice?.brand.slug;

  const [brands, catalog] = await Promise.all([publicBrands(), brandSlug ? brandCatalog(brandSlug) : null]);
  const brand = catalog?.brand;
  const categories = catalog ? flattenTree(catalog.categories.filter((c) => catalog.visible.has(c.id))) : [];
  const category = categories.find((c) => c.id === filters.category);
  const categoryIds = category && catalog ? [...descendantIds(catalog.categories, category.id)] : undefined;

  const productWhere: Prisma.ProductModelWhereInput = {
    ...PUBLIC_PRODUCT,
    ...(brand ? { brandId: brand.id } : {}),
    ...(categoryIds ? { categoryLinks: { some: { categoryId: { in: categoryIds } } } } : {}),
  };
  // Devices for the menu: only those with at least one part.
  const devices = brand
    ? await db.productModel.findMany({
        where: {
          ...productWhere,
          parts: { some: {} },
        },
        orderBy: { name: "asc" },
        select: { id: true, name: true, modelDesignation: true },
        take: 1000,
      })
    : [];
  const device = devices.find((d) => d.id === filters.device);

  // Part categories users see (no archived ones), with translated names.
  const byCategory = filters.mode === "category";
  const partCategories = byCategory
    ? visiblePartCategories(await db.partCategory.findMany({ select: { id: true, parentId: true, name: true, sortOrder: true, status: true } }))
    : [];
  const group = partCategories.find((c) => c.id === filters.group);
  const active = { ...filters, brand: brand?.slug, category: category?.id, device: device?.id, group: group?.id };

  // Filter without the part category: used to count parts in the tree.
  const baseWhere: Prisma.SparePartWhereInput = {
    AND: [
      { status: filters.status ?? { not: "ARCHIVED" } },
      filters.q
        ? {
            OR: [
              { partNumber: textContains(filters.q) },
              ...(showOem ? [{ oemPartNumber: textContains(filters.q) }] : []),
              { name: textContains(filters.q) },
              { nameEn: textContains(filters.q) },
              { nameSl: textContains(filters.q) },
              // Compatibility is free text: this also finds old machines that are not in the portal.
              { compatibleWith: textContains(filters.q) },
            ],
          }
        : {},
      brand ? fitsProducts(device ? { ...productWhere, id: device.id } : productWhere) : {},
    ],
  };
  const where: Prisma.SparePartWhereInput = group
    ? { AND: [baseWhere, { partCategoryId: { in: [...descendantIds(partCategories, group.id)] } }] }
    : baseWhere;
  const publicUse = { productModel: PUBLIC_PRODUCT };
  const [total, parts, groupCounts, allCount] = await Promise.all([
    db.sparePart.count({ where }),
    db.sparePart.findMany({
      where,
      orderBy: { partNumber: "asc" },
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        slug: true,
        partNumber: true,
        name: true,
        oemPartNumber: showOem,
        status: true,
        imageFileId: true,
        replacedBy: { where: { status: { not: "ARCHIVED" } }, select: { id: true, slug: true, partNumber: true, name: true } },
        productParts: { where: publicUse, take: 10, select: { productModel: { select: PRODUCT_LINK } } },
        compatibleWith: true,
        partCategory: { select: { name: true } },
      },
    }),
    byCategory
      ? baseDb.sparePart.groupBy({ by: ["partCategoryId"], where: { AND: [baseWhere, { partCategoryId: { not: null } }] }, _count: { _all: true } })
      : [],
    group ? db.sparePart.count({ where: baseWhere }) : null,
  ]);
  // Links to all active webshops (all countries); the viewer's country webshop comes first.
  const shopLinks = await shopLinksForParts(marketCountry(user?.countryCode, t.locale), parts.map((p) => p.id));
  // Number of parts per category (with subcategories); empty categories are hidden.
  const totals = rollupCounts(partCategories, new Map(groupCounts.map((c) => [c.partCategoryId!, c._count._all])));
  // The path to the chosen category stays visible even when it has no parts for the other filters.
  const groupPath: string[] = [];
  for (let id: string | null | undefined = group?.id; id; id = partCategories.find((c) => c.id === id)?.parentId) groupPath.unshift(id);
  const navNodes = flattenTree(partCategories)
    .filter((c) => (totals.get(c.id) ?? 0) > 0 || groupPath.includes(c.id))
    .map((c) => ({ id: c.id, parentId: c.parentId, name: c.name, count: totals.get(c.id) ?? 0 }));
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(filters.q || brand || device || filters.status || group);
  const clearHref = byCategory ? "/parts" : "/parts?mode=machine";
  const tabClass = (on: boolean) =>
    cn(
      "-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors",
      on ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
    );
  const selectClass =
    "h-10 rounded-md border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50";

  const categoryNav = byCategory && (
    <PartCategoryNav
      nodes={navNodes}
      selectedPath={groupPath}
      href={(id) => partListHref(active, { group: id })}
      title={t("Part categories")}
      allLabel={t("All parts")}
      allCount={t.number(allCount ?? total)}
      emptyText={t("No parts have a category yet.")}
    />
  );

  return (
    // On wider screens the categories are a sidebar along the left edge, as tall as the parts list and sticky on scroll;
    // the content keeps its usual width, centered in the rest of the screen. On narrow screens the categories are above the list.
    <main
      className={cn(
        "grid flex-1 content-start gap-x-6",
        categoryNav ? "lg:grid-cols-[17rem_1fr_minmax(0,80rem)_1fr]" : "lg:grid-cols-[1fr_minmax(0,80rem)_1fr]",
      )}
    >
      <div className={cn("grid min-w-0 content-start gap-6 px-4 pt-8 pb-6", categoryNav ? "lg:col-start-3" : "lg:col-start-2")}>
        {heading}
        {/* Two search modes, only one is active. Search and status stay when switching. */}
        <div className="grid gap-2">
          <nav aria-label={t("Find parts")} className="flex flex-wrap border-b">
            <Link href={partListHref(active, { mode: "category" })} aria-current={byCategory ? "page" : undefined} className={tabClass(byCategory)}>
              {t("By part category")}
            </Link>
            <Link href={partListHref(active, { mode: "machine" })} aria-current={!byCategory ? "page" : undefined} className={tabClass(!byCategory)}>
              {t("By machine")}
            </Link>
          </nav>
          <p className="text-sm text-muted-foreground">
            {byCategory
              ? t("Find a part by its type: drive type, group and subgroup.")
              : t("Choose a brand, a device category or a machine to see the parts that fit it.")}
          </p>
        </div>

        <FilterForm
          action="/parts"
          className={cn(
            "grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2",
            byCategory ? "lg:grid-cols-[3fr_1fr_auto]" : "lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]",
          )}
        >
          {!byCategory && <input type="hidden" name="mode" value="machine" />}
          {group && <input type="hidden" name="group" value={group.id} />}
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t("Search")}</span>
            <SearchSuggest key={filters.q ?? ""} scope="parts" name="q" defaultValue={filters.q} placeholder={showOem ? t("Part number, name or OEM no.") : t("Part number or name")} maxLength={100} className="h-10" />
          </label>
          {!byCategory && (
            <>
              <label className="grid gap-1 text-sm">
                <span className="text-muted-foreground">{t("Brand")}</span>
                <AutoSubmitSelect name="brand" defaultValue={brand?.slug ?? ""} resets={["category", "device"]} className={selectClass}>
                  <option value="">{t("All brands")}</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.slug}>
                      {b.name}
                    </option>
                  ))}
                </AutoSubmitSelect>
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-muted-foreground">{t("Category")}</span>
                <AutoSubmitSelect
                  name="category"
                  defaultValue={category?.id ?? ""}
                  resets={["device"]}
                  disabled={!brand}
                  className={selectClass}
                >
                  <option value="">{brand ? t("All categories") : t("Choose a brand first")}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {"  ".repeat(c.depth)}
                      {c.name}
                    </option>
                  ))}
                </AutoSubmitSelect>
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-muted-foreground">{t("Fits machine")}</span>
                <AutoSubmitSelect name="device" defaultValue={device?.id ?? ""} disabled={!brand} className={selectClass}>
                  <option value="">{brand ? t("All machines") : t("Choose a brand first")}</option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} · {d.modelDesignation}
                    </option>
                  ))}
                </AutoSubmitSelect>
              </label>
            </>
          )}
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t("Status")}</span>
            <AutoSubmitSelect name="status" defaultValue={filters.status ?? ""} className={selectClass}>
              <option value="">{t("Any status")}</option>
              <option value="ACTIVE">{t("Active")}</option>
              <option value="DISCONTINUED">{t("Discontinued")}</option>
            </AutoSubmitSelect>
          </label>
          <div className="flex items-end gap-2">
            <Button type="submit" className="h-10">
              <SlidersHorizontal aria-hidden />
              {t("Filter")}
            </Button>
            {hasFilters && (
              <Button variant="ghost" className="h-10" asChild>
                <Link href={clearHref}>{t("Clear")}</Link>
              </Button>
            )}
          </div>
        </FilterForm>
      </div>
      {categoryNav && (
        <aside className="hidden pb-8 pl-4 lg:col-start-1 lg:row-start-2 lg:block">
          <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto">{categoryNav}</div>
        </aside>
      )}
      <div className={cn("grid min-w-0 content-start gap-6 px-4 pb-8 lg:row-start-2", categoryNav ? "lg:col-start-3" : "lg:col-start-2")}>
        {categoryNav && <div className="lg:hidden">{categoryNav}</div>}
        <div className="grid min-w-0 content-start gap-4">
          <p className="text-sm text-muted-foreground">{t.n(total, "{n} parts")}</p>

          {parts.length === 0 ? (
            <p className="rounded-xl border p-8 text-center text-muted-foreground">{t("No parts found.")}</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-muted-foreground">
                  <tr>
                    <th className="w-16 px-4 py-3">
                      <span className="sr-only">{t("Image")}</span>
                    </th>
                    <th className="px-4 py-3 font-medium">{t("Part number")}</th>
                    <th className="px-4 py-3 font-medium">{t("Name")}</th>
                    <th className="px-4 py-3 font-medium">{t("Fits")}</th>
                    <th className="px-4 py-3 font-medium">{t("Status")}</th>
                    <th className="px-4 py-3 text-right font-medium">{t("Webshop")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {parts.map((part) => {
                    // Devices from parts lists, without repeats; the "Compatible with" text below them.
                    const fits = part.productParts
                      .map((use) => use.productModel)
                      .filter((p, index, all) => all.findIndex((x) => x.id === p.id) === index);
                    return (
                      <tr key={part.id} className="align-top">
                        <td className="px-4 py-2">
                          {part.imageFileId ? (
                            <FramedImage fileId={part.imageFileId} alt="" ratio="square" sizes="48px" className="size-12 rounded-md border" />
                          ) : (
                            <div className="size-12 rounded-md border bg-muted/30" />
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          <Link href={partPath(part)} className="font-medium hover:text-primary hover:underline">
                            {part.partNumber}
                          </Link>
                          {part.oemPartNumber && <div className="text-muted-foreground">OEM {part.oemPartNumber}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <Link href={partPath(part)} className="hover:underline">
                            {part.name}
                          </Link>
                          {part.partCategory && <div className="text-xs text-muted-foreground">{part.partCategory.name}</div>}
                          {part.replacedBy && (
                            <div className="text-muted-foreground">
                              {t("Replaced by")}{" "}
                              <Link href={partPath(part.replacedBy)} className="font-mono text-xs hover:underline">
                                {part.replacedBy.partNumber}
                              </Link>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {fits.length === 0
                            ? !part.compatibleWith && "—"
                            : fits.slice(0, 3).map((p, index) => (
                                <span key={p.id}>
                                  {index > 0 && ", "}
                                  <Link href={productPath(p)} className="hover:text-foreground hover:underline">
                                    {p.name}
                                  </Link>
                                </span>
                              ))}
                          {fits.length > 3 && (
                            <Link href={partPath(part)} className="ml-1 whitespace-nowrap hover:underline">
                              {/* At most ten links; above that the count is not exact. */}
                              +{fits.length - 3}
                              {part.productParts.length === 10 ? "+" : ""} {t("more")}
                            </Link>
                          )}
                          {part.compatibleWith && <div className="line-clamp-2 whitespace-pre-line">{part.compatibleWith}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <PartStatusBadge status={part.status} />
                        </td>
                        <td className="px-4 py-3">
                          <ShopButtons links={shopLinks[part.id] ?? []} title={(shop) => t("Buy on {shop}", { shop })} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {pageCount > 1 && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                {t("Page {page} of {count}", { page: filters.page, count: pageCount })}
              </span>
              <div className="flex gap-2">
                {filters.page > 1 && (
                  <Button variant="outline" size="sm" asChild>
                    <Link href={partListHref(active, { page: filters.page - 1 })}>{t("Previous")}</Link>
                  </Button>
                )}
                {filters.page < pageCount && (
                  <Button variant="outline" size="sm" asChild>
                    <Link href={partListHref(active, { page: filters.page + 1 })}>{t("Next")}</Link>
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
