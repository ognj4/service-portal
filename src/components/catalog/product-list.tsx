// Device list (cards) for a category and for search.
import { FramedImage } from "@/components/framed-image";
import Link from "next/link";
import { Package } from "lucide-react";
import { LIFECYCLE_LABELS } from "@/lib/catalog/product";
import type { ProductCardData } from "@/lib/catalog/queries";
import { productPath } from "@/lib/catalog/links";
import { getT } from "@/lib/i18n/server";

export async function ProductList({ products, showBrand }: { products: ProductCardData[]; showBrand?: boolean }) {
  const t = await getT();
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {products.map((product) => {
        const image = product.coverFileId
          ? { fileId: product.coverFileId, alt: null }
          : product.images[0];
        return (
          <li key={product.id}>
            <Link
              href={productPath(product)}
              className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
            >
              {image ? (
                <FramedImage fileId={image.fileId} alt={image.alt ?? product.name} />
              ) : (
                <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 bg-gradient-to-br from-stone-100 to-stone-200 text-stone-400">
                  <Package className="size-10" aria-hidden />
                  <span className="text-xs">{t("No image")}</span>
                </div>
              )}
              <div className="grid gap-1 border-t p-3">
                <span className="font-medium group-hover:text-primary">{product.name}</span>
                <span className="text-sm text-muted-foreground">
                  {showBrand && `${product.brand.name} · `}
                  {product.modelDesignation} · <span className="font-mono">{product.articleNumber}</span>
                </span>
                {product.lifecycleStatus === "DISCONTINUED" && (
                  <span className="text-xs font-medium text-amber-700">{t(LIFECYCLE_LABELS.DISCONTINUED)}</span>
                )}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
