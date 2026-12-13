import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { saveCategory } from "../actions";
import { brandOptions } from "../parent-options";
import { CatalogForm } from "@/components/admin/catalog-form";

export const metadata: Metadata = { title: "New category · Admin · Service Portal" };

// Nova kategorija na vrhu stabla jednog brenda (npr. Villager → Power tools).
// "+ Category" kod brenda otvara ?brand=<id>, pa je brend već izabran.
// Podkategorija ima svoju stranicu: /admin/categories/<roditelj>/new.
export default function NewCategoryPage(props: PageProps<"/admin/categories/new">) {
  return (
    <div className="grid gap-6">
      <Link href="/admin/categories" className="text-sm text-muted-foreground hover:underline">
        ← All categories
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New category</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NewCategoryForm searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function NewCategoryForm({
  searchParams,
}: {
  searchParams: PageProps<"/admin/categories/new">["searchParams"];
}) {
  await requireAdmin();
  const { brand } = await searchParams;
  const brands = await brandOptions();
  const brandId = typeof brand === "string" && brands.some((b) => b.id === brand) ? brand : null;

  return (
    <CatalogForm
      key={brandId ?? "none"}
      action={saveCategory}
      initial={{ brandId }}
      brandOptions={brands}
      cancelHref="/admin/categories"
      slugPrefix="/brands/villager/"
    />
  );
}
