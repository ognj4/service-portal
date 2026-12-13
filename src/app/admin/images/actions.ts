"use server";
// Server Actions za slike: slike revizije uređaja, logo brenda i slika kategorije.
// Fajl se proverava po sadržaju (checkImage), čuva u R2 (storeImage), a briše se tek kad
// ga više ništa ne koristi (releaseFile).
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { checkImage } from "@/lib/storage/file-type";
import { releaseFile, storeImage } from "@/lib/storage/files";

export type UploadState = { error?: string; success?: string };

const MAX_FILES_PER_UPLOAD = 10;

/** Slike iz forme, proverene. Vraća grešku za prvu lošu sliku. */
async function readImages(formData: FormData, field: string): Promise<File[] | { error: string }> {
  const files = formData
    .getAll(field)
    .filter((value): value is File => value instanceof File && value.size > 0);
  if (files.length === 0) return { error: "Choose at least one image." };
  if (files.length > MAX_FILES_PER_UPLOAD) return { error: `Upload at most ${MAX_FILES_PER_UPLOAD} images at once.` };
  for (const file of files) {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const error = checkImage(file.name, file.size, head);
    if (error) return { error };
  }
  return files;
}

// ---------------------------------------------------------------------------
// Slike revizije uređaja
// ---------------------------------------------------------------------------

function revisionPath(productId: string, revisionId: string) {
  return `/admin/products/${productId}/revisions/${revisionId}`;
}

export async function uploadRevisionImages(
  productId: string,
  revisionId: string,
  _prev: UploadState,
  formData: FormData,
): Promise<UploadState> {
  const actor = await requireAdmin();
  const revision = await db.productRevision.findFirst({
    where: { id: revisionId, productModelId: productId },
    select: { id: true, images: { select: { sortOrder: true, isPrimary: true } } },
  });
  if (!revision) return { error: "This revision no longer exists." };

  const files = await readImages(formData, "images");
  if ("error" in files) return files;

  let sortOrder = Math.max(-1, ...revision.images.map((i) => i.sortOrder)) + 1;
  let hasPrimary = revision.images.some((i) => i.isPrimary);
  for (const file of files) {
    const stored = await storeImage(file, actor.id);
    const image = await db.productImage.create({
      data: { productRevisionId: revisionId, fileId: stored.id, sortOrder: sortOrder++, isPrimary: !hasPrimary },
    });
    hasPrimary = true;
    await writeAudit({
      action: "CREATE",
      entityType: "ProductImage",
      entityId: image.id,
      actorId: actor.id,
      after: { productRevisionId: revisionId, fileId: stored.id, name: stored.originalName },
      ipAddress: await clientIp(),
    });
  }

  revalidatePath(revisionPath(productId, revisionId));
  return { success: files.length === 1 ? "Image uploaded." : `${files.length} images uploaded.` };
}

async function loadImage(imageId: string) {
  return db.productImage.findUnique({
    where: { id: imageId },
    include: { productRevision: { select: { id: true, productModelId: true } } },
  });
}

/** Glavna slika, pomeranje levo/desno. */
export async function arrangeImage(imageId: string, change: "primary" | "earlier" | "later"): Promise<void> {
  const actor = await requireAdmin();
  const image = await loadImage(imageId);
  if (!image) return;
  const revisionId = image.productRevisionId;

  if (change === "primary") {
    await db.$transaction([
      db.productImage.updateMany({ where: { productRevisionId: revisionId }, data: { isPrimary: false } }),
      db.productImage.update({ where: { id: imageId }, data: { isPrimary: true } }),
    ]);
  } else {
    const images = await db.productImage.findMany({
      where: { productRevisionId: revisionId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });
    const index = images.findIndex((i) => i.id === imageId);
    const target = change === "earlier" ? index - 1 : index + 1;
    if (target < 0 || target >= images.length) return;
    [images[index], images[target]] = [images[target], images[index]];
    // Prenumerišemo sve slike redom (0, 1, 2...), tako je redosled uvek jasan.
    await db.$transaction(
      images.map((i, position) => db.productImage.update({ where: { id: i.id }, data: { sortOrder: position } })),
    );
  }
  await writeAudit({
    action: "UPDATE",
    entityType: "ProductImage",
    entityId: imageId,
    actorId: actor.id,
    after: { change },
    ipAddress: await clientIp(),
  });
  revalidatePath(revisionPath(image.productRevision.productModelId, revisionId));
}

export async function setImageAlt(imageId: string, formData: FormData): Promise<void> {
  const actor = await requireAdmin();
  const image = await loadImage(imageId);
  if (!image) return;
  const alt = String(formData.get("alt") ?? "").trim().slice(0, 200) || null;
  await db.productImage.update({ where: { id: imageId }, data: { alt } });
  await writeAudit({
    action: "UPDATE",
    entityType: "ProductImage",
    entityId: imageId,
    actorId: actor.id,
    before: { alt: image.alt },
    after: { alt },
    ipAddress: await clientIp(),
  });
  revalidatePath(revisionPath(image.productRevision.productModelId, image.productRevisionId));
}

export async function deleteImage(imageId: string): Promise<void> {
  const actor = await requireAdmin();
  const image = await loadImage(imageId);
  if (!image) return;

  await db.productImage.delete({ where: { id: imageId } });
  if (image.isPrimary) {
    // Glavna slika je obrisana: glavna postaje prva sledeća.
    const next = await db.productImage.findFirst({
      where: { productRevisionId: image.productRevisionId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    if (next) await db.productImage.update({ where: { id: next.id }, data: { isPrimary: true } });
  }
  await releaseFile(image.fileId);
  await writeAudit({
    action: "DELETE",
    entityType: "ProductImage",
    entityId: imageId,
    actorId: actor.id,
    before: { productRevisionId: image.productRevisionId, fileId: image.fileId },
    ipAddress: await clientIp(),
  });
  revalidatePath(revisionPath(image.productRevision.productModelId, image.productRevisionId));
}

// ---------------------------------------------------------------------------
// Logo brenda, slika kategorije i cover uređaja (po jedna slika)
// ---------------------------------------------------------------------------

type Owner = { kind: "Brand" | "Category" | "ProductModel"; id: string };

async function currentFileId(owner: Owner): Promise<string | null | undefined> {
  switch (owner.kind) {
    case "Brand":
      return (await db.brand.findUnique({ where: { id: owner.id }, select: { logoFileId: true } }))?.logoFileId;
    case "Category":
      return (await db.category.findUnique({ where: { id: owner.id }, select: { imageFileId: true } }))?.imageFileId;
    case "ProductModel":
      return (await db.productModel.findUnique({ where: { id: owner.id }, select: { coverFileId: true } }))
        ?.coverFileId;
  }
}

async function setOwnerFile(owner: Owner, fileId: string | null) {
  switch (owner.kind) {
    case "Brand":
      await db.brand.update({ where: { id: owner.id }, data: { logoFileId: fileId } });
      break;
    case "Category":
      await db.category.update({ where: { id: owner.id }, data: { imageFileId: fileId } });
      break;
    case "ProductModel":
      await db.productModel.update({ where: { id: owner.id }, data: { coverFileId: fileId } });
      break;
  }
}

const ownerPath = (owner: Owner) =>
  owner.kind === "Brand"
    ? `/admin/brands/${owner.id}`
    : owner.kind === "Category"
      ? `/admin/categories/${owner.id}`
      : `/admin/products/${owner.id}`;

export async function uploadSingleImage(owner: Owner, _prev: UploadState, formData: FormData): Promise<UploadState> {
  const actor = await requireAdmin();
  const previous = await currentFileId(owner);
  if (previous === undefined) return { error: "This record no longer exists." };

  const files = await readImages(formData, "image");
  if ("error" in files) return files;
  const stored = await storeImage(files[0], actor.id);

  await setOwnerFile(owner, stored.id);
  if (previous && previous !== stored.id) await releaseFile(previous);
  await writeAudit({
    action: "UPDATE",
    entityType: owner.kind,
    entityId: owner.id,
    actorId: actor.id,
    before: { imageFileId: previous },
    after: { imageFileId: stored.id, name: stored.originalName },
    ipAddress: await clientIp(),
  });
  revalidatePath(ownerPath(owner));
  return { success: "Image saved." };
}

export async function removeSingleImage(owner: Owner): Promise<void> {
  const actor = await requireAdmin();
  const previous = await currentFileId(owner);
  if (!previous) return;
  await setOwnerFile(owner, null);
  await releaseFile(previous);
  await writeAudit({
    action: "UPDATE",
    entityType: owner.kind,
    entityId: owner.id,
    actorId: actor.id,
    before: { imageFileId: previous },
    after: { imageFileId: null },
    ipAddress: await clientIp(),
  });
  revalidatePath(ownerPath(owner));
}
