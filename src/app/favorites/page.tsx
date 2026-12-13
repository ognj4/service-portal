// Omiljeni uređaji prijavljenog korisnika.
import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { ProductList } from "@/components/catalog/product-list";
import { requireUser } from "@/lib/auth/dal";
import { favoriteProducts } from "@/lib/catalog/personal";

export const metadata: Metadata = { title: "Favorites · Service Portal" };

export default function FavoritesPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl content-start gap-6 px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">Favorites</h1>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
          <Favorites />
        </Suspense>
      </main>
    </div>
  );
}

async function Favorites() {
  const user = await requireUser();
  const products = await favoriteProducts(user.id);
  if (products.length === 0) {
    return (
      <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
        No favorites yet. Open a device and click &quot;Add to favorites&quot;.
      </p>
    );
  }
  return <ProductList products={products} showBrand />;
}
