"use server";
// Server Actions for categories: save (new or edit) and archive.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { getT } from "@/lib/i18n/server";
import { clientIp } from "@/lib/auth/session";
import { releaseFile } from "@/lib/storage/files";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { canMoveCategory, descendantIds } from "@/lib/catalog/category-tree";
import { CATEGORY_FIELDS, CategorySchema } from "@/lib/catalog/validation";
import { byOrderThenName, moveInList, orderUpdates, type MoveDirection } from "@/lib/catalog/ordering";
import type { RecordStatus } from "@/generated/prisma/enums";

export async function saveCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "") || null;
  const values = formValues(formData, CATEGORY_FIELDS);

  const parsed = CategorySchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const { parentId, brandId: chosenBrandId, ...fields } = parsed.data;

  // The whole category table is small (a few hundred rows at most), so we read it at once.
  const all = await db.category.findMany({
    select: { id: true, parentId: true, brandId: true, name: true, slug: true, sortOrder: true },
  });
  const before = id ? all.find((c) => c.id === id) : undefined;
  if (id && !before) return { message: "This category no longer exists.", values };

  // A subcategory always belongs to its parent's brand; a top-level category to the brand from the form.
  let brandId: string;
  if (parentId) {
    const parent = all.find((c) => c.id === parentId);
    if (!parent) return { errors: { parentId: ["Select an existing parent category."] }, values };
    if (id && !canMoveCategory(all, id, parentId)) {
      return {
        errors: { parentId: ["A category cannot be placed under itself or one of its subcategories."] },
        values,
      };
    }
    brandId = parent.brandId;
  } else {
    const brand = chosenBrandId
      ? await db.brand.findUnique({ where: { id: chosenBrandId }, select: { id: true } })
      : null;
    if (!brand) return { errors: { brandId: ["Select a brand."] }, values };
    brandId = brand.id;
  }

  // The slug must be unique within the brand. When a whole branch moves to another brand,
  // we check all its subcategories too.
  const subtree = id ? descendantIds(all, id) : new Set<string>();
  const moving = [{ id: id ?? "", slug: fields.slug }, ...all.filter((c) => c.id !== id && subtree.has(c.id))];
  const movesBrand = !before || before.brandId !== brandId;
  const toCheck = movesBrand ? moving : moving.slice(0, 1);
  const clash = toCheck.find((m) =>
    all.some((c) => c.brandId === brandId && !subtree.has(c.id) && c.id !== id && c.slug === m.slug),
  );
  if (clash) {
    return {
      errors: {
        slug: [
          clash.id === (id ?? "")
            ? "Another category of this brand already uses this address."
            : `Subcategory address "${clash.slug}" is already used in that brand. Rename it first.`,
        ],
      },
      values,
    };
  }

  // A device can only be in categories of its own brand, so a branch with devices can't move to another brand.
  if (id && before && before.brandId !== brandId) {
    const links = await db.productCategoryLink.findMany({
      where: { categoryId: { in: [...subtree] } },
      distinct: ["productModelId"],
      select: { productModelId: true },
    });
    const linked = links.length;
    if (linked > 0) {
      return {
        errors: {
          brandId: [
            `Products in this category or its subcategories: ${linked}. Move them first.`,
          ],
        },
        values,
      };
    }
  }

  const data = { ...fields, parentId, brandId };
  const category = await db.$transaction(async (tx) => {
    const saved = id
      ? await tx.category.update({ where: { id }, data })
      : await tx.category.create({ data });
    if (id && before && before.brandId !== brandId && subtree.size > 1) {
      await tx.category.updateMany({ where: { id: { in: [...subtree] } }, data: { brandId } });
    }
    return saved;
  });

  const snapshot = (c: { name: string; slug: string; brandId: string; parentId: string | null; sortOrder: number }) => ({
    name: c.name,
    slug: c.slug,
    brandId: c.brandId,
    parentId: c.parentId,
    sortOrder: c.sortOrder,
  });
  await writeAudit({
    action: id ? "UPDATE" : "CREATE",
    entityType: "Category",
    entityId: category.id,
    actorId: actor.id,
    before: before ? snapshot(before) : undefined,
    after: snapshot(category),
    ipAddress: await clientIp(),
  });

  revalidatePath("/admin/categories");
  redirect("/admin/categories");
}

/**
 * Archive and restore. An archived category is hidden from users,
 * together with all subcategories below it.
 */
export async function setCategoryStatus(id: string, status: RecordStatus): Promise<void> {
  const actor = await requireAdmin();
  const before = await db.category.findUnique({ where: { id }, select: { status: true } });
  if (!before || before.status === status) return;

  await db.category.update({ where: { id }, data: { status } });
  await writeAudit({
    action: status === "ARCHIVED" ? "ARCHIVE" : "UPDATE",
    entityType: "Category",
    entityId: id,
    actorId: actor.id,
    before: { status: before.status },
    after: { status },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/categories");
  revalidatePath(`/admin/categories/${id}`);
}

export type DeleteState = { error?: string };

/**
 * Real delete, only for a category with no subcategories and no devices.
 * A category that is in use is archived instead.
 */
export async function deleteCategory(id: string): Promise<DeleteState> {
  const actor = await requireAdmin();
  const category = await db.category.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      slug: true,
      imageFileId: true,
      brandId: true,
      parentId: true,
      _count: { select: { children: true, productLinks: true } },
    },
  });
  if (!category) redirect("/admin/categories");
  const t = await getT();
  if (category._count.productLinks > 0) {
    return {
      error: t("{name} still has {count}. Remove them from this category first, or archive it.", {
        name: category.name,
        count: t.n(category._count.productLinks, "{n} products"),
      }),
    };
  }
  if (category._count.children > 0) {
    return {
      error: t("{name} still has {count}. Delete or move them first, or archive it.", {
        name: category.name,
        count: t.n(category._count.children, "{n} subcategories"),
      }),
    };
  }

  await db.category.delete({ where: { id } });
  if (category.imageFileId) await releaseFile(category.imageFileId);
  await writeAudit({
    action: "DELETE",
    entityType: "Category",
    entityId: id,
    actorId: actor.id,
    before: { name: category.name, slug: category.slug, brandId: category.brandId, parentId: category.parentId },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/categories");
  redirect("/admin/categories");
}

/** Moves a category one place up or down among categories with the same parent. */
export async function moveCategory(id: string, direction: MoveDirection): Promise<void> {
  const actor = await requireAdmin();
  const category = await db.category.findUnique({ where: { id }, select: { brandId: true, parentId: true } });
  if (!category) return;
  const siblings = (
    await db.category.findMany({
      where: { brandId: category.brandId, parentId: category.parentId },
      select: { id: true, name: true, sortOrder: true },
    })
  ).sort(byOrderThenName);
  const ids = moveInList(siblings.map((c) => c.id), id, direction);
  if (!ids) return;
  await db.$transaction(orderUpdates(siblings, ids).map(([categoryId, sortOrder]) => db.category.update({ where: { id: categoryId }, data: { sortOrder } })));
  await writeAudit({ action: "UPDATE", entityType: "Category", entityId: id, actorId: actor.id, after: { move: direction }, ipAddress: await clientIp() });
  revalidatePath("/admin/categories");
  revalidatePath("/", "layout");
}

/** Moves a device one place up or down in the device list of one category. */
export async function moveProductInCategory(categoryId: string, productId: string, direction: MoveDirection): Promise<void> {
  const actor = await requireAdmin();
  const links = (
    await db.productCategoryLink.findMany({
      where: { categoryId },
      select: { id: true, sortOrder: true, productModelId: true, productModel: { select: { name: true } } },
    })
  )
    .map((l) => ({ id: l.id, sortOrder: l.sortOrder, name: l.productModel.name, productId: l.productModelId }))
    .sort(byOrderThenName);
  const link = links.find((l) => l.productId === productId);
  if (!link) return;
  const ids = moveInList(links.map((l) => l.id), link.id, direction);
  if (!ids) return;
  await db.$transaction(orderUpdates(links, ids).map(([linkId, sortOrder]) => db.productCategoryLink.update({ where: { id: linkId }, data: { sortOrder } })));
  await writeAudit({ action: "UPDATE", entityType: "ProductCategoryLink", entityId: link.id, actorId: actor.id, after: { categoryId, productId, move: direction }, ipAddress: await clientIp() });
  revalidatePath(`/admin/categories/${categoryId}`);
  revalidatePath("/", "layout");
}
