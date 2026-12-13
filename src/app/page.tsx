// Početna strana: pretraga, nedavno gledani uređaji i pločice brendova. Samo za prijavljene.
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { SearchForm } from "@/components/catalog/search-form";
import { Tile } from "@/components/catalog/tile";
import { requireUser } from "@/lib/auth/dal";
import { publicBrands } from "@/lib/catalog/queries";
import { recentProducts } from "@/lib/catalog/personal";
import { clearRecentlyViewed } from "@/app/favorites/actions";
import { ProductList } from "@/components/catalog/product-list";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl content-start gap-10 px-4 py-12">
        <section className="grid gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">Find a device</h1>
          <SearchForm />
        </section>
        <Suspense>
          <RecentlyViewed />
        </Suspense>
        <section className="grid gap-4">
          <h2 className="text-lg font-semibold">Brands</h2>
          <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
            <Brands />
          </Suspense>
        </section>
      </main>
    </div>
  );
}

async function Brands() {
  // Zaštita na serveru: bez prijave ovde se ne stiže (preusmerenje na /login).
  await requireUser();
  const brands = await publicBrands();
  if (brands.length === 0) {
    return (
      <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
        No devices have been published yet.
      </p>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {brands.map((brand) => (
        <li key={brand.id}>
          <Tile href={`/brands/${brand.slug}`} title={brand.name} imageFileId={brand.logoFileId} />
        </li>
      ))}
    </ul>
  );
}

async function RecentlyViewed() {
  const user = await requireUser();
  const products = await recentProducts(user.id, 8);
  if (products.length === 0) return null;
  return (
    <section className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Recently viewed</h2>
        <form action={clearRecentlyViewed}>
          <Button type="submit" variant="ghost" size="sm">
            Clear history
          </Button>
        </form>
      </div>
      <ProductList products={products} showBrand />
    </section>
  );
}
