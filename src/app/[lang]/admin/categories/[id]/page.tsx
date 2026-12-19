import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteCategory, moveProductInCategory, saveCategory, setCategoryStatus } from "../actions";
import { brandOptions, parentOptions } from "../parent-options";
import { Button } from "@/components/ui/button";
import { CatalogForm } from "@/components/admin/catalog-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { RecordStatusBadge } from "@/components/admin/record-status-badge";
import { MoveButtons } from "@/components/admin/move-buttons";
import { PublishStatusBadge } from "@/components/admin/publish-status-badge";
import { SingleImageField } from "@/components/admin/single-image-field";
import { SpecFields } from "./spec-fields";
import { Collapsible, EditLayout, Panel } from "@/components/admin/form-layout";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Edit category", "Admin");

export default async function EditCategoryPage(props: PageProps<"/[lang]/admin/categories/[id]">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/categories" className="text-sm text-muted-foreground hover:underline">
        {t("← All categories")}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <EditCategory params={props.params} />
      </Suspense>
    </div>
  );
}

async function EditCategory({ params }: { params: PageProps<"/[lang]/admin/categories/[id]">["params"] }) {
  const t = await getT();
  await requireAdmin();
  const { id } = await params;
  const category = await db.category.findUnique({
    where: { id },
    include: { _count: { select: { children: true, productLinks: true } }, brand: { select: { name: true } } },
  });
  if (!category) notFound();

  const archived = category.status === "ARCHIVED";
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          <span className="text-muted-foreground">{category.brand.name} › </span>
          {category.name}
        </h1>
        <RecordStatusBadge status={category.status} />
        <Link
          href={`/admin/categories/${category.id}/new`}
          className="ml-auto text-sm text-muted-foreground hover:text-foreground hover:underline"
        >
          {t("+ Add subcategory")}
        </Link>
      </div>
      <EditLayout
        aside={
          <>
            <SingleImageField owner={{ kind: "Category", id: category.id }} fileId={category.imageFileId} title={t("Image")} />
            <Panel
              title={archived ? t("Restore category") : t("Archive category")}
              description={
                archived
                  ? t("The category will be visible to users again.")
                  : category._count.children > 0
                    ? t("Archived categories are hidden from users, together with their subcategories ({count}). Nothing is deleted.", {
                        count: category._count.children,
                      })
                    : t("Archived categories are hidden from users. Nothing is deleted.")
              }
            >
              <form action={setCategoryStatus.bind(null, category.id, archived ? "ACTIVE" : "ARCHIVED")}>
                <Button type="submit" variant="outline">
                  {archived ? t("Restore") : t("Archive")}
                </Button>
              </form>
            </Panel>
            <Panel
              title={t("Delete category")}
              description={
                category._count.children + category._count.productLinks > 0
                  ? t("Only a category without subcategories and products can be deleted. {name} has {subcategories} and {products}. Move them first, or archive it instead.", {
                      name: category.name,
                      subcategories: t.n(category._count.children, "{n} subcategories"),
                      products: t.n(category._count.productLinks, "{n} products"),
                    })
                  : t("Deletes the category permanently. This cannot be undone.")
              }
            >
              <DeleteButton
                action={deleteCategory.bind(null, category.id)}
                disabled={category._count.children + category._count.productLinks > 0}
                confirmText={t("Delete {name} permanently? This cannot be undone.", { name: category.name })}
              />
            </Panel>
          </>
        }
      >
        <CatalogForm
          translatedName
          key={category.id}
          action={saveCategory}
          initial={category}
          parentOptions={await parentOptions({ excludeId: category.id })}
          brandOptions={await brandOptions()}
          cancelHref="/admin/categories"
          slugPrefix="/brands/villager/"
        />
        <SpecFields categoryId={category.id} />
        <ProductOrder categoryId={category.id} />
      </EditLayout>
    </>
  );
}

/** Devices directly in this category, in the order users see them; the arrows change the order. */
async function ProductOrder({ categoryId }: { categoryId: string }) {
  const t = await getT();
  const links = await db.productCategoryLink.findMany({
    where: { categoryId },
    orderBy: [{ sortOrder: "asc" }, { productModel: { name: "asc" } }],
    select: {
      productModel: { select: { id: true, name: true, articleNumber: true, modelDesignation: true, publishStatus: true } },
    },
  });
  if (links.length === 0) return null;
  return (
    <Collapsible title={t("Devices in this category")} summary={links.length}>
      <p className="text-sm text-muted-foreground">{t("Users see the devices in this order. Use the arrows to change it.")}</p>
      <ul className="divide-y rounded-xl border text-sm">
        {links.map(({ productModel: product }, index) => (
          <li key={product.id} className="flex items-center gap-3 px-3 py-1.5">
            <MoveButtons
              label={product.name}
              up={index > 0 ? moveProductInCategory.bind(null, categoryId, product.id, "up") : undefined}
              down={index < links.length - 1 ? moveProductInCategory.bind(null, categoryId, product.id, "down") : undefined}
            />
            <Link href={`/admin/products/${product.id}`} className="min-w-0 flex-1 hover:underline">
              {product.name} <span className="text-muted-foreground">· {product.modelDesignation}</span>
            </Link>
            <span className="font-mono text-xs text-muted-foreground">{product.articleNumber}</span>
            <PublishStatusBadge status={product.publishStatus} />
          </li>
        ))}
      </ul>
    </Collapsible>
  );
}
