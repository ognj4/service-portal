// Search results: /search?q=VK 100. The whole portal: devices, documents, service info
// and spare parts; an exact code comes first.
import { Suspense } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { ProductList } from "@/components/catalog/product-list";
import { SearchForm } from "@/components/catalog/search-form";
import { getViewer } from "@/lib/auth/dal";
import { ServiceInfoList } from "@/components/catalog/service-info-list";
import { searchDocuments, searchParts, searchProducts, searchServiceInfo } from "@/lib/catalog/queries";
import { partPath, productPath } from "@/lib/catalog/links";
import { getT, pageMetadata } from "@/lib/i18n/server";
import { cleanSearchText } from "@/lib/search-text";

export const generateMetadata = () => pageMetadata("Search");

type Props = PageProps<"/[lang]/search">;

export default async function SearchPage(props: Props) {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader search={false} />
      <main className="mx-auto grid w-full max-w-7xl content-start gap-6 px-4 py-8">
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <Results searchParams={props.searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Results({ searchParams }: { searchParams: Props["searchParams"] }) {
  const [{ role }, t] = await Promise.all([getViewer(), getT()]);
  const { q } = await searchParams;
  const query = cleanSearchText(q);
  const [products, documents, serviceInfo, parts] = await Promise.all([
    searchProducts(query),
    searchDocuments(query, role),
    searchServiceInfo(query, role), // empty for visitors and regular users (staff only)
    searchParts(query, role),
  ]);
  const nothing = products.length + documents.length + serviceInfo.length + parts.length === 0;

  return (
    <>
      <Breadcrumbs items={[{ label: t("Home"), href: "/" }, { label: t("Search") }]} />
      {/* key: the field refreshes when the query changes (e.g. the Back button). */}
      <SearchForm key={query} defaultValue={query} />
      {query === "" ? (
        <p className="text-sm text-muted-foreground">
          {t("Enter a device name, model or article number, a document title or a part number.")}
        </p>
      ) : nothing ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
          {t("Nothing found for “{query}”.", { query })}
        </p>
      ) : (
        <>
          <h1 className="sr-only">{t("Search results for “{query}”", { query })}</h1>
          {products.length > 0 && (
            <section className="grid gap-3">
              <h2 className="text-lg font-semibold">{t.n(products.length, "{n} devices")}</h2>
              <ProductList products={products} showBrand />
            </section>
          )}
          {documents.length > 0 && (
            <section className="grid gap-3">
              <h2 className="text-lg font-semibold">{t.n(documents.length, "{n} documents")}</h2>
              <DocumentList documents={documents} />
            </section>
          )}
          {serviceInfo.length > 0 && (
            <section className="grid gap-3">
              <h2 className="text-lg font-semibold">{t.n(serviceInfo.length, "{n} service info")}</h2>
              <ServiceInfoList items={serviceInfo} showBrand />
            </section>
          )}
          {parts.length > 0 && (
            <section className="grid gap-3">
              <h2 className="text-lg font-semibold">{t.n(parts.length, "{n} spare parts")}</h2>
              <PartList parts={parts} />
            </section>
          )}
        </>
      )}
    </>
  );
}

async function DocumentList({ documents }: { documents: Awaited<ReturnType<typeof searchDocuments>> }) {
  const t = await getT();
  return (
    <ul className="divide-y rounded-xl border">
      {documents.map((document) => {
        const products = document.links.map((l) => l.productModel);
        const languages = document.languages.map((l) => l.toUpperCase()).join(", ");
        return (
          <li key={document.id} className="grid gap-1 px-4 py-3">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-medium">{document.title}</span>
              <span className="text-sm text-muted-foreground">
                {[document.type.name, languages].filter(Boolean).join(" · ")}
              </span>
            </div>
            <p className="flex flex-wrap gap-x-2 text-sm">
              <span className="text-muted-foreground">{t("For:")}</span>
              {products.map((product, index) => (
                <span key={product.id}>
                  <Link href={`${productPath(product)}#documents`} className="hover:text-primary hover:underline">
                    {product.name}
                  </Link>
                  {index < products.length - 1 && ","}
                </span>
              ))}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

async function PartList({ parts }: { parts: Awaited<ReturnType<typeof searchParts>> }) {
  const t = await getT();
  return (
    <ul className="divide-y rounded-xl border">
      {parts.map((part) => (
        <li key={part.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
          <Link href={partPath(part)} className="font-mono font-medium hover:text-primary hover:underline">
            {part.partNumber}
          </Link>
          <span className="flex-1">{part.name}</span>
          {part.oemPartNumber && <span className="font-mono text-xs text-muted-foreground">OEM {part.oemPartNumber}</span>}
          {part.replacedBy && part.replacedBy.status !== "ARCHIVED" && (
            <span className="text-sm">
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700">{t("Replaced by")}</span>{" "}
              <Link href={partPath(part.replacedBy)} className="font-mono hover:underline">
                {part.replacedBy.partNumber}
              </Link>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
