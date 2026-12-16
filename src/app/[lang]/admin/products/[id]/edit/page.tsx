import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { productFormOptions } from "../../options";
import { ProductForm } from "@/components/admin/product-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Edit product", "Admin");

export default async function EditProductPage(props: PageProps<"/[lang]/admin/products/[id]/edit">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <EditProduct params={props.params} />
      </Suspense>
    </div>
  );
}

async function EditProduct({ params }: { params: PageProps<"/[lang]/admin/products/[id]/edit">["params"] }) {
  const t = await getT();
  await requireAdmin();
  const { id } = await params;
  const [product, { brands, categories }] = await Promise.all([
    db.productModel.findUnique({
      where: { id },
      include: { categoryLinks: { select: { categoryId: true, isPrimary: true } } },
    }),
    productFormOptions(),
  ]);
  if (!product) notFound();

  return (
    <>
      <Link href={`/admin/products/${product.id}`} className="text-sm text-muted-foreground hover:underline">
        ← {product.name}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("Edit product")}</h1>
      <ProductForm
        key={product.id}
        brands={brands}
        categories={categories}
        initial={{
          ...product,
          categoryIds: product.categoryLinks.map((l) => l.categoryId),
          primaryCategoryId: product.categoryLinks.find((l) => l.isPrimary)?.categoryId ?? null,
        }}
      />
    </>
  );
}
