import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { productFormOptions } from "../options";
import { ProductForm } from "@/components/admin/product-form";

export const metadata: Metadata = { title: "New product · Admin · Service Portal" };

export default function NewProductPage() {
  return (
    <div className="grid gap-6">
      <Link href="/admin/products" className="text-sm text-muted-foreground hover:underline">
        ← All products
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New product</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NewProduct />
      </Suspense>
    </div>
  );
}

async function NewProduct() {
  await requireAdmin();
  const { brands, categories } = await productFormOptions();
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
  return <ProductForm brands={brands} categories={categories} />;
}
