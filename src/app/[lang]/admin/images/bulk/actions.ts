"use server";
// Server Actions for bulk image upload: the plan (what goes where), uploading images one by one and,
// in replace mode, removing old device images only after all new images of that device are uploaded.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { lookupCodes, planImages, type ImageFile, type PlanRow } from "@/lib/images/bulk";
import { checkImage } from "@/lib/storage/file-type";
import { releaseFile, storeImage } from "@/lib/storage/files";

const MAX_FILES = 2000;

/** Plan for the chosen files: a device or part for each file, by the code in its name. */
export async function planBulkImages(input: { files: ImageFile[]; replace: boolean }): Promise<{ rows?: PlanRow[]; error?: string }> {
  await requireAdmin();
  const files = Array.isArray(input.files) ? input.files : [];
  if (files.length === 0) return { error: "Choose JPG, PNG or WebP images." };
  if (files.length > MAX_FILES) return { error: `Choose at most ${MAX_FILES} images at once.` };

  const codes = lookupCodes(files.map((f) => String(f.name)));
  const [products, parts] = await Promise.all([
    db.productModel.findMany({
      where: { articleNumber: { in: codes, mode: "insensitive" } },
      select: { id: true, articleNumber: true, name: true, images: { select: { file: { select: { sha256: true } } } } },
    }),
    db.sparePart.findMany({
      where: { partNumber: { in: codes, mode: "insensitive" } },
      select: { id: true, partNumber: true, name: true, imageFile: { select: { sha256: true } } },
    }),
  ]);
  const rows = planImages(
    files,
    {
      products: products.map((p) => ({ id: p.id, articleNumber: p.articleNumber, name: p.name, imageSha256: p.images.map((i) => i.file.sha256) })),
      parts: parts.map((p) => ({ id: p.id, partNumber: p.partNumber, name: p.name, imageSha256: p.imageFile?.sha256 ?? null })),
    },
    { replace: input.replace === true },
  );
  return { rows };
}

/**
 * Uploads one image to a device (added at the end of the gallery) or to a part (replaces the part image).
 * The client sends images of the same device in order, one by one, so the order stays as in the plan.
 */
export async function uploadBulkImage(formData: FormData): Promise<{ imageId?: string; skipped?: string; error?: string }> {
  const actor = await requireAdmin();
  const file = formData.get("file");
  const kind = formData.get("kind");
  const targetId = String(formData.get("targetId") ?? "");
  const replace = formData.get("replace") === "1";
  if (!(file instanceof File)) return { error: "Missing file." };
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const fileError = checkImage(file.name, file.size, head);
  if (fileError) return { error: fileError };

  if (kind === "product") {
    const product = await db.productModel.findUnique({
      where: { id: targetId },
      select: { id: true, images: { select: { sortOrder: true, isPrimary: true, file: { select: { sha256: true } } } } },
    });
    if (!product) return { error: "This product no longer exists." };
    const stored = await storeImage(file, actor.id);
    if (!replace && product.images.some((i) => i.file.sha256 === stored.sha256)) return { skipped: "This product already has the same image." };
    const image = await db.productImage.create({
      data: {
        productModelId: product.id,
        fileId: stored.id,
        sortOrder: Math.max(-1, ...product.images.map((i) => i.sortOrder)) + 1,
        isPrimary: !product.images.some((i) => i.isPrimary),
      },
    });
    await writeAudit({
      action: "CREATE",
      entityType: "ProductImage",
      entityId: image.id,
      actorId: actor.id,
      after: { productModelId: product.id, fileId: stored.id, name: stored.originalName, bulk: true },
      ipAddress: await clientIp(),
    });
    revalidatePath(`/admin/products/${product.id}`);
    return { imageId: image.id };
  }

  if (kind === "part") {
    const part = await db.sparePart.findUnique({ where: { id: targetId }, select: { id: true, imageFileId: true } });
    if (!part) return { error: "This part no longer exists." };
    const stored = await storeImage(file, actor.id);
    if (part.imageFileId === stored.id) return { skipped: "This part already has the same image." };
    await db.sparePart.update({ where: { id: part.id }, data: { imageFileId: stored.id } });
    if (part.imageFileId) await releaseFile(part.imageFileId);
    await writeAudit({
      action: "UPDATE",
      entityType: "SparePart",
      entityId: part.id,
      actorId: actor.id,
      before: { imageFileId: part.imageFileId },
      after: { imageFileId: stored.id, name: stored.originalName, bulk: true },
      ipAddress: await clientIp(),
    });
    revalidatePath(`/admin/parts/${part.id}`);
    return { imageId: part.id };
  }

  return { error: "Missing data." };
}

/**
 * Replace: the device keeps only the new images (keepIds, in this order), the first is the main one.
 * The client calls this only after all new images of the device are uploaded.
 */
export async function keepOnlyProductImages(productId: string, keepIds: string[]): Promise<{ removed?: number; error?: string }> {
  const actor = await requireAdmin();
  const images = await db.productImage.findMany({ where: { productModelId: productId }, select: { id: true, fileId: true } });
  const keep = keepIds.filter((id) => images.some((i) => i.id === id));
  if (keep.length === 0) return { error: "No new images to keep." };
  const remove = images.filter((i) => !keep.includes(i.id));

  await db.$transaction([
    db.productImage.deleteMany({ where: { id: { in: remove.map((i) => i.id) } } }),
    ...keep.map((id, position) => db.productImage.update({ where: { id }, data: { sortOrder: position, isPrimary: position === 0 } })),
  ]);
  for (const fileId of new Set(remove.map((i) => i.fileId))) await releaseFile(fileId);
  await writeAudit({
    action: "UPDATE",
    entityType: "ProductModel",
    entityId: productId,
    actorId: actor.id,
    before: { imageIds: images.map((i) => i.id) },
    after: { imageIds: keep, bulkReplace: true },
    ipAddress: await clientIp(),
  });
  revalidatePath(`/admin/products/${productId}`);
  return { removed: remove.length };
}
