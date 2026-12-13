// Rezultati pretrage: /search?q=VK 100. Tačna šifra artikla, model ili EAN idu prvi.
import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { ProductList } from "@/components/catalog/product-list";
import { SearchForm } from "@/components/catalog/search-form";
import { requireUser } from "@/lib/auth/dal";
import { searchProducts } from "@/lib/catalog/queries";

export const metadata: Metadata = { title: "Search · Service Portal" };

type Props = PageProps<"/search">;

export default function SearchPage(props: Props) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-5xl content-start gap-6 px-4 py-8">
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
          <Results searchParams={props.searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Results({ searchParams }: { searchParams: Props["searchParams"] }) {
  await requireUser();
  const { q } = await searchParams;
  const query = (typeof q === "string" ? q : "").trim().slice(0, 100);
  const products = await searchProducts(query);

  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Search" }]} />
      {/* key: polje se osveži kada se promeni upit (npr. dugme Nazad). */}
      <SearchForm key={query} defaultValue={query} />
      {query === "" ? (
        <p className="text-sm text-muted-foreground">Enter a device name, model or article number.</p>
      ) : products.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
          No devices found for “{query}”.
        </p>
      ) : (
        <section className="grid gap-3">
          <h1 className="text-lg font-semibold">
            {products.length === 1 ? "1 device" : `${products.length} devices`} for “{query}”
          </h1>
          <ProductList products={products} showBrand />
        </section>
      )}
    </>
  );
}
