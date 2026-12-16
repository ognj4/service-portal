// Omiljeni uređaji prijavljenog korisnika.
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { ProductList } from "@/components/catalog/product-list";
import { requireUser } from "@/lib/auth/dal";
import { favoriteProducts } from "@/lib/catalog/personal";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Favorites");

export default async function FavoritesPage() {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl content-start gap-6 px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Favorites")}</h1>
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <Favorites />
        </Suspense>
      </main>
    </div>
  );
}

async function Favorites() {
  const user = await requireUser();
  const [products, t] = await Promise.all([favoriteProducts(user.id), getT()]);
  if (products.length === 0) {
    return (
      <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
        {t('No favorites yet. Open a device and click "Add to favorites".')}
      </p>
    );
  }
  return <ProductList products={products} showBrand />;
}
