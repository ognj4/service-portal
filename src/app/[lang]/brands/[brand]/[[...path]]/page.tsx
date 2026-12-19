// Brand and category browsing: /brands/villager, /brands/villager/garden-tools/cultivators.
// Only categories that have published devices are shown. Open to visitors too.
// The device list in a category has spec filters (fields marked "Filterable").
// Search is the one in the header (the whole portal); a second box here would do the same search.
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { ProductList } from "@/components/catalog/product-list";
import { SpecFilters } from "@/components/catalog/spec-filters";
import { cn } from "@/lib/utils";
import { tileGradient } from "@/lib/tile-color";
import { CategoryTile } from "@/components/catalog/category-tile";
import { getViewer } from "@/lib/auth/dal";
import { resolveCategoryPath, visibleChildren } from "@/lib/catalog/browse";
import { brandCatalog, productsInCategory, specFilterData } from "@/lib/catalog/queries";
import { ancestorChain } from "@/lib/catalog/attributes";
import { applySpecFilters, filterableDefinitions, parseSpecFilters } from "@/lib/catalog/spec-filter";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Browse");

type Props = PageProps<"/[lang]/brands/[brand]/[[...path]]">;

export default async function BrowsePage(props: Props) {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl content-start gap-6 px-4 py-8">
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <Browse params={props.params} searchParams={props.searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Browse({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [, t] = await Promise.all([getViewer(), getT()]);
  const { brand: brandSlug, path = [] } = await params;
  const catalog = await brandCatalog(brandSlug);
  if (!catalog) notFound();
  const { brand, categories, visible, productCounts } = catalog;
  // A brand without published devices is not shown (it isn't on the home page either).
  if (visible.size === 0) notFound();

  const slugs = path.map((s) => decodeURIComponent(s));
  const chain = resolveCategoryPath(categories, slugs, visible);
  if (!chain) notFound();
  const current = chain.at(-1);

  const children = visibleChildren(categories, current?.id ?? null, visible);
  const products = current ? await productsInCategory(current.id) : [];

  // Spec filters: only when the category has at least two devices.
  const filterData =
    current && products.length > 1
      ? await specFilterData(
          ancestorChain(categories, current.id),
          products.map((p) => p.id),
        )
      : null;
  const query = await searchParams;
  const definitions = filterableDefinitions(filterData?.definitions ?? []);
  const selections = parseSpecFilters(definitions, query);
  const { matching, facets } = applySpecFilters(
    definitions,
    filterData?.values ?? [],
    products.map((p) => p.id),
    selections,
  );
  const shown = products.filter((p) => matching.has(p.id));
  const stateKey = JSON.stringify(query);

  const base = `/brands/${brand.slug}`;
  const crumbs = [
    { label: t("Home"), href: "/" },
    { label: brand.name, href: current ? base : undefined },
    ...chain.map((c, i) => ({
      label: c.name,
      href: i < chain.length - 1 ? `${base}/${slugs.slice(0, i + 1).join("/")}` : undefined,
    })),
  ];
  const here = [base, ...slugs].join("/");
  const description = current ? current.description : brand.description;

  return (
    <>
      <Breadcrumbs items={crumbs} />
      <div className="flex items-center gap-4">
        <span
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xl font-bold text-white shadow-sm",
            tileGradient(current?.name ?? brand.name),
          )}
          aria-hidden
        >
          {(current?.name ?? brand.name).slice(0, 1).toUpperCase()}
        </span>
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{current?.name ?? brand.name}</h1>
          {description && <p className="max-w-2xl text-muted-foreground">{description}</p>}
        </div>
      </div>

      {children.length > 0 && (
        <section className="grid gap-3">
          {current && products.length > 0 && <h2 className="text-lg font-semibold">{t("Subcategories")}</h2>}
          <ul className="grid gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {children.map((child) => (
              <li key={child.id}>
                <CategoryTile
                  href={`${here}/${child.slug}`}
                  title={child.name}
                  description={child.description}
                  count={productCounts.get(child.id)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {products.length > 0 && (
        <section className="grid gap-3">
          {children.length > 0 && <h2 className="text-lg font-semibold">{t("Devices")}</h2>}
          {facets.length > 0 ? (
            <div className="grid gap-6 lg:grid-cols-[16rem_1fr] lg:items-start">
              <SpecFilters action={here} facets={facets} active={selections.size} stateKey={stateKey} />
              <div className="grid content-start gap-3">
                <p className="text-sm text-muted-foreground">{t.n(shown.length, "{n} devices")}</p>
                {shown.length > 0 ? (
                  <ProductList products={shown} />
                ) : (
                  <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
                    {t("No devices match the selected filters.")}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <ProductList products={products} />
          )}
        </section>
      )}

      {children.length === 0 && products.length === 0 && (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">{t("Nothing here yet.")}</p>
      )}
    </>
  );
}
