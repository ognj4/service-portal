import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { saveCategory } from "../actions";
import { brandOptions } from "../parent-options";
import { CatalogForm } from "@/components/admin/catalog-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("New category", "Admin");

// New top-level category in a brand's tree (e.g. Villager → Power tools).
// "+ Category" next to a brand opens ?brand=<id>, so the brand is already chosen.
// A subcategory has its own page: /admin/categories/<parent>/new.
export default async function NewCategoryPage(props: PageProps<"/[lang]/admin/categories/new">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/categories" className="text-sm text-muted-foreground hover:underline">
        {t("← All categories")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("New category")}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NewCategoryForm searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function NewCategoryForm({
  searchParams,
}: {
  searchParams: PageProps<"/[lang]/admin/categories/new">["searchParams"];
}) {
  await requireAdmin();
  const { brand } = await searchParams;
  const brands = await brandOptions();
  const brandId = typeof brand === "string" && brands.some((b) => b.id === brand) ? brand : null;

  return (
    <CatalogForm
      translatedName
      key={brandId ?? "none"}
      action={saveCategory}
      initial={{ brandId }}
      brandOptions={brands}
      cancelHref="/admin/categories"
      slugPrefix="/brands/villager/"
    />
  );
}
