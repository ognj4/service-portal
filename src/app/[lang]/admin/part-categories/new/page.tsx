import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { savePartCategory } from "../actions";
import { partCategorySelectOptions } from "../options";
import { SavedName } from "../saved-name";
import { PartCategoryForm } from "@/components/admin/part-category-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("New part category", "Admin");

// New part category at the top of the tree (e.g. a new drive type). A subcategory has its own page: /admin/part-categories/<parent>/new.
export default async function NewPartCategoryPage(props: PageProps<"/[lang]/admin/part-categories/new">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/part-categories" className="text-sm text-muted-foreground hover:underline">
        {t("← All part categories")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("New part category")}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NewForm searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function NewForm({ searchParams }: { searchParams: PageProps<"/[lang]/admin/part-categories/new">["searchParams"] }) {
  await requireAdmin();
  const { saved } = await searchParams;
  return (
    <>
      <SavedName id={typeof saved === "string" ? saved : undefined} />
      <PartCategoryForm
        key={typeof saved === "string" ? saved : "new"}
        action={savePartCategory}
        parentOptions={await partCategorySelectOptions()}
        cancelHref="/admin/part-categories"
      />
    </>
  );
}
