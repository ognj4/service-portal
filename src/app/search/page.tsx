// Rezultati pretrage: /search?q=VK 100. Uređaji i rezervni delovi; tačna šifra ide prva.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { ProductList } from "@/components/catalog/product-list";
import { SearchForm } from "@/components/catalog/search-form";
import { requireUser } from "@/lib/auth/dal";
import { searchParts, searchProducts } from "@/lib/catalog/queries";
import { partPath } from "@/lib/catalog/links";

export const metadata: Metadata = { title: "Search · Service Portal" };

type Props = PageProps<"/search">;

export default function SearchPage(props: Props) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader search={false} />
      <main className="mx-auto grid w-full max-w-7xl content-start gap-6 px-4 py-8">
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
  const [products, parts] = await Promise.all([searchProducts(query), searchParts(query)]);
  const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Search" }]} />
      {/* key: polje se osveži kada se promeni upit (npr. dugme Nazad). */}
      <SearchForm key={query} defaultValue={query} />
      {query === "" ? (
        <p className="text-sm text-muted-foreground">Enter a device name, model, article number or part number.</p>
      ) : products.length === 0 && parts.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
          Nothing found for “{query}”.
        </p>
      ) : (
        <>
          <h1 className="sr-only">Search results for “{query}”</h1>
          {products.length > 0 && (
            <section className="grid gap-3">
              <h2 className="text-lg font-semibold">{count(products.length, "device", "devices")}</h2>
              <ProductList products={products} showBrand />
            </section>
          )}
          {parts.length > 0 && (
            <section className="grid gap-3">
              <h2 className="text-lg font-semibold">{count(parts.length, "spare part", "spare parts")}</h2>
              <PartList parts={parts} />
            </section>
          )}
        </>
      )}
    </>
  );
}

function PartList({ parts }: { parts: Awaited<ReturnType<typeof searchParts>> }) {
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
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700">Replaced by</span>{" "}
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
