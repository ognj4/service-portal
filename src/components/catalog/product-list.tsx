// Lista uređaja (kartice) za kategoriju i pretragu.
import Image from "next/image";
import Link from "next/link";
import { LIFECYCLE_LABELS } from "@/lib/catalog/product";
import type { ProductCardData } from "@/lib/catalog/queries";

export function ProductList({ products, showBrand }: { products: ProductCardData[]; showBrand?: boolean }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {products.map((product) => {
        const image = product.revisions[0]?.images[0];
        return (
          <li key={product.id}>
            <Link
              href={`/products/${product.id}`}
              className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card transition hover:border-primary hover:shadow-sm"
            >
              <div className="flex aspect-[4/3] items-center justify-center bg-muted/30 p-3">
                {image ? (
                  <Image
                    src={`/api/files/${image.fileId}`}
                    alt={image.alt ?? product.name}
                    width={400}
                    height={300}
                    unoptimized
                    className="max-h-full w-auto object-contain"
                  />
                ) : (
                  <span className="text-sm text-muted-foreground">No image</span>
                )}
              </div>
              <div className="grid gap-1 border-t p-3">
                <span className="font-medium group-hover:text-primary">{product.name}</span>
                <span className="text-sm text-muted-foreground">
                  {showBrand && `${product.brand.name} · `}
                  {product.modelDesignation} · <span className="font-mono">{product.articleNumber}</span>
                </span>
                {product.lifecycleStatus === "DISCONTINUED" && (
                  <span className="text-xs font-medium text-amber-700">{LIFECYCLE_LABELS.DISCONTINUED}</span>
                )}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
