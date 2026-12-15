"use server";
// Server Actions za uređaje i njihove revizije.
// Svaka akcija sama zove requireAdmin: Server Action može da pozove bilo ko ko zna njegov ID.
import { revalidatePath } from "next/cache";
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

export type DeleteState = { error?: string };

// ---------------------------------------------------------------------------
// Uređaj
// ---------------------------------------------------------------------------

export async function saveProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "") || null;
  const categoryIds = [...new Set(formData.getAll("categoryIds").map(String))];
  const primaryCategoryId = String(formData.get("primaryCategoryId") ?? "") || null;
  // Izbor kategorija vraćamo formi kao tekst, da se ne izgubi posle greške.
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

  // Uređaj i njegove kategorije se čuvaju zajedno: ili uspe sve, ili ništa.
  const product = await db.$transaction(async (tx) => {
    // Slug (šifra u linku) se pravi za novi uređaj i menja samo kad se promeni šifra artikla.
    const slug =
      !before || before.articleNumber !== data.articleNumber
        ? (await productSlugs(tx, [data.articleNumber], id ?? undefined))[0]
        : undefined;
    const saved = id
      ? await tx.productModel.update({ where: { id }, data: { ...data, ...(slug ? { slug } : {}), updatedById: actor.id } })
      : await tx.productModel.create({ data: { ...data, slug: slug!, createdById: actor.id, updatedById: actor.id } });
    // Postojeće veze ostaju (čuvaju redosled uređaja u kategoriji); nove idu na kraj kategorije.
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
  // "Save & add next": nova prazna forma, sa brendom i kategorijama upravo sačuvanog uređaja.
  if (formData.get("next") === "new") redirect(`/admin/products/new?saved=${product.id}`);
  redirect(`/admin/products/${product.id}`);
}

/** Objava, vraćanje u nacrt i arhiviranje. Korisnici vide samo objavljene uređaje. */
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

/**
 * Pravo brisanje uređaja, zajedno sa revizijama i vezama sa kategorijama i dokumentima.
 * Sami dokumenti ostaju (mogu biti vezani i za druge uređaje).
 */
export async function deleteProduct(id: string): Promise<DeleteState> {
  await removeProduct(id);
  redirect("/admin/products");
}

/** Brisanje iz liste uređaja: lista ostaje otvorena (sa filterima). */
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

  // Slike se brišu zajedno sa uređajem; fajlove posle oslobađamo ako ih ništa drugo ne koristi.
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
// Revizija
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

/** Brisanje revizije, zajedno sa redovima delova i vezama dokumenata koji važe samo za nju. */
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
