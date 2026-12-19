import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { savePartCategory } from "../../actions";
import { allPartCategories, partCategorySelectOptions } from "../../options";
import { SavedName } from "../../saved-name";
import { partCategoryPath } from "@/lib/parts/part-categories";
import { PartCategoryForm } from "@/components/admin/part-category-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("New subcategory", "Admin");

// New subcategory: the parent is in the URL (/admin/part-categories/<parent>/new), so it is already chosen.
export default async function NewPartSubcategoryPage(props: PageProps<"/[lang]/admin/part-categories/[id]/new">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/part-categories" className="text-sm text-muted-foreground hover:underline">
        {t("← All part categories")}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NewSubcategory params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function NewSubcategory({
  params,
  searchParams,
}: {
  params: PageProps<"/[lang]/admin/part-categories/[id]/new">["params"];
  searchParams: PageProps<"/[lang]/admin/part-categories/[id]/new">["searchParams"];
}) {
  const t = await getT();
  await requireAdmin();
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const parent = await db.partCategory.findUnique({ where: { id }, select: { id: true } });
  if (!parent) notFound();
  const path = partCategoryPath(await allPartCategories(), parent.id);
  const savedId = typeof saved === "string" ? saved : undefined;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{t("New subcategory of {name}", { name: path ?? "" })}</h1>
      <SavedName id={savedId} />
      <PartCategoryForm
        key={savedId ?? parent.id}
        action={savePartCategory}
        initial={{ parentId: parent.id }}
        parentOptions={await partCategorySelectOptions()}
        cancelHref="/admin/part-categories"
      />
    </>
  );
}
