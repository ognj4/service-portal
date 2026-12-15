import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { productFormOptions } from "../options";
import { ProductForm } from "@/components/admin/product-form";
import { SavedNotice } from "@/components/admin/form-layout";

export const metadata: Metadata = { title: "New product · Admin · Service Portal" };

type Props = PageProps<"/admin/products/new">;

export default function NewProductPage(props: Props) {
  return (
    <div className="grid gap-6">
      <Link href="/admin/products" className="text-sm text-muted-foreground hover:underline">
        ← All products
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New product</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NewProduct searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function NewProduct({ searchParams }: { searchParams: Props["searchParams"] }) {
  await requireAdmin();
  const { saved } = await searchParams;
  const [{ brands, categories }, savedProduct] = await Promise.all([
    productFormOptions(),
    typeof saved === "string"
      ? db.productModel.findUnique({
          where: { id: saved },
          select: {
            id: true,
            name: true,
            brandId: true,
            categoryLinks: { select: { categoryId: true, isPrimary: true } },
          },
        })
      : null,
  ]);
  if (brands.length === 0) {
    return (
      <p className="rounded-xl border p-8 text-center text-muted-foreground">
        Products belong to a brand.{" "}
        <Link href="/admin/brands/new" className="font-medium text-foreground underline underline-offset-4">
          Add a brand
        </Link>{" "}
        first.
      </p>
    );
  }
  return (
    <>
      {savedProduct && (
        <SavedNotice>
          Saved{" "}
          <Link href={`/admin/products/${savedProduct.id}`} className="font-medium underline underline-offset-4">
            {savedProduct.name}
          </Link>
          . Brand and categories are kept for the next product.
        </SavedNotice>
      )}
      {/* key: posle svakog čuvanja forma kreće ispočetka; brend i kategorije ostaju od prethodnog uređaja. */}
      <ProductForm
        key={savedProduct?.id ?? "new"}
        brands={brands}
        categories={categories}
        initial={
          savedProduct
            ? {
                brandId: savedProduct.brandId,
                categoryIds: savedProduct.categoryLinks.map((l) => l.categoryId),
                primaryCategoryId: savedProduct.categoryLinks.find((l) => l.isPrimary)?.categoryId ?? null,
              }
            : undefined
        }
      />
    </>
  );
}
