import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { saveCategory } from "../../actions";
import { parentOptions } from "../../parent-options";
import { CatalogForm } from "@/components/admin/catalog-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("New subcategory", "Admin");

// New subcategory: the parent is in the URL (/admin/categories/<parent>/new), so it is already chosen.
export default async function NewSubcategoryPage(props: PageProps<"/[lang]/admin/categories/[id]/new">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/categories" className="text-sm text-muted-foreground hover:underline">
        {t("← All categories")}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NewSubcategory params={props.params} />
      </Suspense>
    </div>
  );
}

async function NewSubcategory({ params }: { params: PageProps<"/[lang]/admin/categories/[id]/new">["params"] }) {
  const t = await getT();
  await requireAdmin();
  const { id } = await params;
  const parent = await db.category.findUnique({
    where: { id },
    select: { id: true, name: true, brandId: true, brand: { select: { name: true } } },
  });
  if (!parent) notFound();

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("New subcategory of {name}", { name: `${parent.brand.name} › ${parent.name}` })}
      </h1>
      <CatalogForm
        translatedName
        key={parent.id}
        action={saveCategory}
        initial={{ parentId: parent.id }}
        parentOptions={await parentOptions({ brandId: parent.brandId })}
        cancelHref="/admin/categories"
        slugPrefix="/brands/villager/power-tools/"
      />
    </>
  );
}
