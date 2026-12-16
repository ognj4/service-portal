import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteBrand, saveBrand, setBrandStatus } from "../actions";
import { Button } from "@/components/ui/button";
import { CatalogForm } from "@/components/admin/catalog-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { RecordStatusBadge } from "@/components/admin/record-status-badge";
import { SingleImageField } from "@/components/admin/single-image-field";
import { EditLayout, Panel } from "@/components/admin/form-layout";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Edit brand", "Admin");

export default async function EditBrandPage(props: PageProps<"/[lang]/admin/brands/[id]">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/brands" className="text-sm text-muted-foreground hover:underline">
        {t("← All brands")}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <EditBrand params={props.params} />
      </Suspense>
    </div>
  );
}

async function EditBrand({ params }: { params: PageProps<"/[lang]/admin/brands/[id]">["params"] }) {
  const t = await getT();
  await requireAdmin();
  const { id } = await params;
  const brand = await db.brand.findUnique({
    where: { id },
    include: { _count: { select: { categories: true, products: true } } },
  });
  if (!brand) notFound();

  const archived = brand.status === "ARCHIVED";
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{brand.name}</h1>
        <RecordStatusBadge status={brand.status} />
      </div>
      <EditLayout
        aside={
          <>
            <SingleImageField owner={{ kind: "Brand", id: brand.id }} fileId={brand.logoFileId} title={t("Logo")} />
            <Panel
              title={archived ? t("Restore brand") : t("Archive brand")}
              description={
                archived
                  ? t("The brand will be visible to users again.")
                  : t("Archived brands are hidden from users but kept, so links from models and documents stay intact.")
              }
            >
              <form action={setBrandStatus.bind(null, brand.id, archived ? "ACTIVE" : "ARCHIVED")}>
                <Button type="submit" variant="outline">
                  {archived ? t("Restore") : t("Archive")}
                </Button>
              </form>
            </Panel>
            <Panel
              title={t("Delete brand")}
              description={
                brand._count.categories + brand._count.products > 0
                  ? t("Only a brand without categories and products can be deleted. {name} has {categories} and {products}. Delete or move them first, or archive the brand instead.", {
                      name: brand.name,
                      categories: t.n(brand._count.categories, "{n} categories"),
                      products: t.n(brand._count.products, "{n} products"),
                    })
                  : t("Deletes the brand permanently. This cannot be undone.")
              }
            >
              <DeleteButton
                action={deleteBrand.bind(null, brand.id)}
                disabled={brand._count.categories + brand._count.products > 0}
                confirmText={t("Delete {name} permanently? This cannot be undone.", { name: brand.name })}
              />
            </Panel>
          </>
        }
      >
        <CatalogForm key={brand.id} action={saveBrand} initial={brand} cancelHref="/admin/brands" slugPrefix="/brands/" />
      </EditLayout>
    </>
  );
}
