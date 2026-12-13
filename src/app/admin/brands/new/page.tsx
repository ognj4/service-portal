import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { saveBrand } from "../actions";
import { CatalogForm } from "@/components/admin/catalog-form";

export const metadata: Metadata = { title: "New brand · Admin · Service Portal" };

export default function NewBrandPage() {
  return (
    <div className="grid gap-6">
      <Link href="/admin/brands" className="text-sm text-muted-foreground hover:underline">
        ← All brands
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New brand</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NewBrandForm />
      </Suspense>
    </div>
  );
}

async function NewBrandForm() {
  await requireAdmin();
  return <CatalogForm action={saveBrand} cancelHref="/admin/brands" slugPrefix="/brands/" />;
}
