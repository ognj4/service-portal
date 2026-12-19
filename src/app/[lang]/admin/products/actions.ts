"use server";
// Server Actions for devices and their revisions.
// Each action calls requireAdmin itself: anyone who knows a Server Action's ID can call it.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { releaseFile } from "@/lib/storage/files";
import { productSlugs } from "@/lib/catalog/link-lookup";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import {
  PRODUCT_FIELDS,
  ProductSchema,
  REVISION_FIELDS,
  RevisionSchema,
  checkProductCategories,
} from "@/lib/catalog/product";
import type { PublishStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import {
  isPublishStatus,
  normalizeProductFilter,
  productListWhere,
  type ProductListFilter,
} from "@/lib/catalog/product-filter";

export type DeleteState = { error?: string };

// ---------------------------------------------------------------------------
// Device
// ---------------------------------------------------------------------------

export async function saveProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "") || null;
  const categoryIds = [...new Set(formData.getAll("categoryIds").map(String))];
  const primaryCategoryId = String(formData.get("primaryCategoryId") ?? "") || null;
  // We send the chosen categories back to the form as text, so they aren't lost after an error.
  const values = {
    ...formValues(formData, PRODUCT_FIELDS),
    categoryIds: categoryIds.join(","),
    primaryCategoryId: primaryCategoryId ?? "",
  };

  const parsed = ProductSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const data = parsed.data;

  const before = id
    ? await db.productModel.findUnique({
        where: { id },
        include: { categoryLinks: { select: { categoryId: true, isPrimary: true } } },
      })
    : null;
  if (id && !before) return { message: "This product no longer exists.", values };

  const brand = await db.brand.findUnique({
    where: { id: data.brandId },
    select: { id: true, categories: { select: { id: true } } },
  });
  if (!brand) return { errors: { brandId: ["Select a brand."] }, values };

  const categoryError = checkProductCategories(
    categoryIds,
    primaryCategoryId,
    new Set(brand.categories.map((c) => c.id)),
  );
  if (categoryError) return { errors: { categoryIds: [categoryError] }, values };

  const taken = await db.productModel.findFirst({
    where: { articleNumber: data.articleNumber, ...(id ? { NOT: { id } } : {}) },
    select: { name: true },
  });
  if (taken) {
    return { errors: { articleNumber: [`This article number is already used by ${taken.name}.`] }, values };
  }

  // The device and its categories are saved together: either everything succeeds or nothing does.
  const product = await db.$transaction(async (tx) => {
    // The slug (code in the link) is made for a new device and changes only when the article number changes.
    const slug =
      !before || before.articleNumber !== data.articleNumber
        ? (await productSlugs(tx, [data.articleNumber], id ?? undefined))[0]
        : undefined;
    const saved = id
      ? await tx.productModel.update({ where: { id }, data: { ...data, ...(slug ? { slug } : {}), updatedById: actor.id } })
      : await tx.productModel.create({ data: { ...data, slug: slug!, createdById: actor.id, updatedById: actor.id } });
    // Existing links stay (they keep the device order in the category); new ones go to the end of the category.
    const existing = await tx.productCategoryLink.findMany({ where: { productModelId: saved.id }, select: { categoryId: true } });
    const kept = new Set(existing.map((l) => l.categoryId));
    await tx.productCategoryLink.deleteMany({ where: { productModelId: saved.id, categoryId: { notIn: categoryIds } } });
    for (const categoryId of categoryIds) {
      const isPrimary = categoryId === primaryCategoryId;
      if (kept.has(categoryId)) {
        await tx.productCategoryLink.update({
          where: { productModelId_categoryId: { productModelId: saved.id, categoryId } },
          data: { isPrimary },
        });
      } else {
        const last = await tx.productCategoryLink.aggregate({ where: { categoryId }, _max: { sortOrder: true } });
        await tx.productCategoryLink.create({
          data: { productModelId: saved.id, categoryId, isPrimary, sortOrder: (last._max.sortOrder ?? -1) + 1 },
        });
      }
    }
    return saved;
  });

  await writeAudit({
    action: id ? "UPDATE" : "CREATE",
    entityType: "ProductModel",
    entityId: product.id,
    actorId: actor.id,
    before: before
      ? {
          name: before.name,
          articleNumber: before.articleNumber,
          brandId: before.brandId,
          categoryIds: before.categoryLinks.map((l) => l.categoryId),
        }
      : undefined,
    after: { name: product.name, articleNumber: product.articleNumber, brandId: product.brandId, categoryIds },
    ipAddress: await clientIp(),
  });

  revalidatePath("/admin/products");
  // "Save & add next": a new empty form, with the brand and categories of the device just saved.
  if (formData.get("next") === "new") redirect(`/admin/products/new?saved=${product.id}`);
  redirect(`/admin/products/${product.id}`);
}

/** Publish, back to draft and archive. Users see only published devices. */
export async function setProductStatus(id: string, status: PublishStatus): Promise<void> {
  const actor = await requireAdmin();
  const before = await db.productModel.findUnique({ where: { id }, select: { publishStatus: true } });
  if (!before || before.publishStatus === status) return;

  await db.productModel.update({ where: { id }, data: { publishStatus: status, updatedById: actor.id } });
  await writeAudit({
    action: status === "PUBLISHED" ? "PUBLISH" : status === "ARCHIVED" ? "ARCHIVE" : "UPDATE",
    entityType: "ProductModel",
    entityId: id,
    actorId: actor.id,
    before: { publishStatus: before.publishStatus },
    after: { publishStatus: status },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/products");
  revalidatePath(`/admin/products/${id}`);
}

export type BulkStatusTarget = { ids: string[] } | { filter: ProductListFilter };
export type BulkStatusResult = { changed?: number; error?: string };

const BULK_LIMIT = 5000;
const BULK_CHUNK = 500;

/**
 * Bulk status change from the device list: the selected devices or all that match the filter
 * (the filter is applied again on the server). Devices that already have that status are skipped,
 * and each changed device gets its own audit log row, same as a single publish.
 */
export async function setProductsStatus(target: BulkStatusTarget, status: PublishStatus): Promise<BulkStatusResult> {
  const actor = await requireAdmin();
  if (!isPublishStatus(status)) return { error: "Unknown status." };

  let where: Prisma.ProductModelWhereInput;
  if ("ids" in target) {
    const ids = Array.isArray(target.ids) ? [...new Set(target.ids.filter((id) => typeof id === "string"))] : [];
    if (ids.length === 0) return { error: "Select at least one product." };
    if (ids.length > BULK_LIMIT) return { error: `At most ${BULK_LIMIT} products at once.` };
    where = { id: { in: ids } };
  } else {
    where = productListWhere(normalizeProductFilter(target.filter ?? {}));
  }

  const products = await db.productModel.findMany({
    where: { AND: [where, { publishStatus: { not: status } }] },
    select: { id: true, publishStatus: true },
    take: BULK_LIMIT + 1,
  });
  if (products.length > BULK_LIMIT) return { error: `More than ${BULK_LIMIT} products match. Narrow the filter.` };
  if (products.length === 0) return { changed: 0 };

  const ipAddress = await clientIp();
  const action = status === "PUBLISHED" ? "PUBLISH" : status === "ARCHIVED" ? "ARCHIVE" : "UPDATE";
  for (let i = 0; i < products.length; i += BULK_CHUNK) {
    const chunk = products.slice(i, i + BULK_CHUNK);
    await db.$transaction([
      db.productModel.updateMany({
        where: { id: { in: chunk.map((p) => p.id) } },
        data: { publishStatus: status, updatedById: actor.id },
      }),
      db.auditLog.createMany({
        data: chunk.map((p) => ({
          action,
          entityType: "ProductModel",
          entityId: p.id,
          actorId: actor.id,
          before: { publishStatus: p.publishStatus },
          after: { publishStatus: status },
          ipAddress,
        })),
      }),
    ]);
  }

  revalidatePath("/admin/products", "layout");
  return { changed: products.length };
}

/**
 * Real delete of a device, together with its revisions and its links to categories and documents.
 * The documents themselves stay (they may be linked to other devices too).
 */
export async function deleteProduct(id: string): Promise<DeleteState> {
  await removeProduct(id);
  redirect("/admin/products");
}

/** Delete from the device list: the list stays open (with its filters). */
export async function deleteProductFromList(id: string): Promise<DeleteState> {
  return removeProduct(id);
}

async function removeProduct(id: string): Promise<DeleteState> {
  const actor = await requireAdmin();
  const product = await db.productModel.findUnique({
    where: { id },
    select: { name: true, articleNumber: true, brandId: true, coverFileId: true },
  });
  if (!product) return {};
  const { coverFileId, ...before } = product;

  // Images are deleted with the device; afterwards we release the files if nothing else uses them.
  const [images, drawings] = await Promise.all([
    db.productImage.findMany({ where: { productModelId: id }, select: { fileId: true } }),
    db.drawing.findMany({ where: { productModelId: id }, select: { svgFileId: true } }),
  ]);
  await db.productModel.delete({ where: { id } });
  for (const image of images) await releaseFile(image.fileId);
  for (const drawing of drawings) await releaseFile(drawing.svgFileId);
  if (coverFileId) await releaseFile(coverFileId);
  await writeAudit({
    action: "DELETE",
    entityType: "ProductModel",
    entityId: id,
    actorId: actor.id,
    before,
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/products");
  return {};
}

// ---------------------------------------------------------------------------
// Revision
// ---------------------------------------------------------------------------

export async function saveRevision(
  productId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "") || null;
  const values = formValues(formData, REVISION_FIELDS);

  const parsed = RevisionSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const data = parsed.data;

  const product = await db.productModel.findUnique({ where: { id: productId }, select: { id: true } });
  if (!product) return { message: "This product no longer exists.", values };
  const before = id
    ? await db.productRevision.findFirst({ where: { id, productModelId: productId } })
    : null;
  if (id && !before) return { message: "This revision no longer exists.", values };

  const taken = await db.productRevision.findFirst({
    where: { productModelId: productId, label: data.label, ...(id ? { NOT: { id } } : {}) },
    select: { id: true },
  });
  if (taken) return { errors: { label: ["This product already has a revision with this label."] }, values };

  const revision = id
    ? await db.productRevision.update({ where: { id }, data })
    : await db.productRevision.create({ data: { ...data, productModelId: productId } });
  await db.productModel.update({ where: { id: productId }, data: { updatedById: actor.id } });

  const snapshot = (r: typeof revision) => ({
    productModelId: r.productModelId,
    label: r.label,
    yearFrom: r.yearFrom,
    yearTo: r.yearTo,
    publishStatus: r.publishStatus,
    lifecycleStatus: r.lifecycleStatus,
  });
  await writeAudit({
    action: id ? "UPDATE" : "CREATE",
    entityType: "ProductRevision",
    entityId: revision.id,
    actorId: actor.id,
    before: before ? snapshot(before) : undefined,
    after: snapshot(revision),
    ipAddress: await clientIp(),
  });

  revalidatePath(`/admin/products/${productId}`);
  redirect(`/admin/products/${productId}?tab=revisions`);
}

/** Deletes a revision, together with parts rows and document links that apply only to it. */
export async function deleteRevision(productId: string, revisionId: string): Promise<DeleteState> {
  const actor = await requireAdmin();
  const revision = await db.productRevision.findFirst({
    where: { id: revisionId, productModelId: productId },
    select: { label: true },
  });
  if (!revision) redirect(`/admin/products/${productId}`);

  await db.productRevision.delete({ where: { id: revisionId } });
  await writeAudit({
    action: "DELETE",
    entityType: "ProductRevision",
    entityId: revisionId,
    actorId: actor.id,
    before: { productModelId: productId, label: revision.label },
    ipAddress: await clientIp(),
  });
  revalidatePath(`/admin/products/${productId}`);
  redirect(`/admin/products/${productId}?tab=revisions`);
}
