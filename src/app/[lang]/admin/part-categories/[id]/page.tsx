import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deletePartCategory, savePartCategory, setPartCategoryStatus } from "../actions";
import { allPartCategories, partCategorySelectOptions } from "../options";
import { descendantIds } from "@/lib/catalog/category-tree";
import { partCategoryPath } from "@/lib/parts/part-categories";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "@/components/admin/delete-button";
import { RecordStatusBadge } from "@/components/admin/record-status-badge";
import { PartCategoryForm } from "@/components/admin/part-category-form";
import { EditLayout, Panel } from "@/components/admin/form-layout";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Edit part category", "Admin");

type Props = PageProps<"/[lang]/admin/part-categories/[id]">;

export default async function EditPartCategoryPage(props: Props) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/part-categories" className="text-sm text-muted-foreground hover:underline">
        {t("← All part categories")}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <EditPartCategory params={props.params} />
      </Suspense>
    </div>
  );
}

async function EditPartCategory({ params }: { params: Props["params"] }) {
  const t = await getT();
  await requireAdmin();
  const { id } = await params;
  const category = await db.partCategory.findUnique({
    where: { id },
    include: { _count: { select: { children: true, parts: true } } },
  });
  if (!category) notFound();
  const all = await allPartCategories();
  const path = partCategoryPath(all, category.id) ?? category.name;
  const parentPath = partCategoryPath(all, category.parentId);
  // Parts in the category and all its subcategories (link to the parts list with that filter).
  const partsInBranch = await db.sparePart.count({ where: { partCategoryId: { in: [...descendantIds(all, category.id)] } } });
  const archived = category.status === "ARCHIVED";
  const used = category._count.children + category._count.parts;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {parentPath && <span className="text-muted-foreground">{parentPath} › </span>}
          {category.name}
        </h1>
        <RecordStatusBadge status={category.status} />
        <Link href={`/admin/part-categories/${category.id}/new`} className="ml-auto text-sm text-muted-foreground hover:text-foreground hover:underline">
          {t("+ Add subcategory")}
        </Link>
      </div>
      <EditLayout
        aside={
          <>
            <Panel title={t("Parts")} description={t("Parts in {name} and its subcategories: {count}.", { name: path, count: partsInBranch })}>
              <Button variant="outline" asChild>
                <Link href={`/admin/parts?category=${category.id}`}>{t("Show parts")}</Link>
              </Button>
            </Panel>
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
              <form action={setPartCategoryStatus.bind(null, category.id, archived ? "ACTIVE" : "ARCHIVED")}>
                <Button type="submit" variant="outline">
                  {archived ? t("Restore") : t("Archive")}
                </Button>
              </form>
            </Panel>
            <Panel
              title={t("Delete category")}
              description={
                used > 0
                  ? t("Only a category without subcategories and parts can be deleted. {name} has {subcategories} and {parts}. Move them first, or archive it instead.", {
                      name: category.name,
                      subcategories: t.n(category._count.children, "{n} subcategories"),
                      parts: t.n(category._count.parts, "{n} parts"),
                    })
                  : t("Deletes the category permanently. This cannot be undone.")
              }
            >
              <DeleteButton
                action={deletePartCategory.bind(null, category.id)}
                disabled={used > 0}
                confirmText={t("Delete {name} permanently? This cannot be undone.", { name: category.name })}
              />
            </Panel>
          </>
        }
      >
        <PartCategoryForm
          key={category.id}
          action={savePartCategory}
          initial={category}
          parentOptions={await partCategorySelectOptions({ excludeId: category.id })}
          cancelHref="/admin/part-categories"
        />
      </EditLayout>
    </>
  );
}
