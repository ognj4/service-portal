"use server";
// Server Actions for images: device images, cover, brand logo, category image, part image, news images
// and the fixed home page background.
// A file is checked by its content (checkImage), stored in R2 (storeImage), and deleted only when
// nothing uses it anymore (releaseFile).
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { checkImage } from "@/lib/storage/file-type";
import { releaseFile, storeImage } from "@/lib/storage/files";
import { HOME_SETTINGS_ID } from "@/lib/slides/slides";

export type UploadState = { error?: string; success?: string };

const MAX_FILES_PER_UPLOAD = 10;

/** Images from the form, checked. Returns an error for the first bad image. */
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
// Device images
// ---------------------------------------------------------------------------

function productPath(productId: string) {
  return `/admin/products/${productId}`;
}

export async function uploadProductImages(productId: string, _prev: UploadState, formData: FormData): Promise<UploadState> {
  const actor = await requireAdmin();
  const product = await db.productModel.findUnique({
    where: { id: productId },
    select: { id: true, images: { select: { sortOrder: true, isPrimary: true } } },
  });
  if (!product) return { error: "This product no longer exists." };

  const files = await readImages(formData, "images");
  if ("error" in files) return files;

  let sortOrder = Math.max(-1, ...product.images.map((i) => i.sortOrder)) + 1;
  let hasPrimary = product.images.some((i) => i.isPrimary);
  for (const file of files) {
    const stored = await storeImage(file, actor.id);
    const image = await db.productImage.create({
      data: { productModelId: productId, fileId: stored.id, sortOrder: sortOrder++, isPrimary: !hasPrimary },
    });
    hasPrimary = true;
    await writeAudit({
      action: "CREATE",
      entityType: "ProductImage",
      entityId: image.id,
      actorId: actor.id,
      after: { productModelId: productId, fileId: stored.id, name: stored.originalName },
      ipAddress: await clientIp(),
    });
  }

  revalidatePath(productPath(productId));
  return { success: files.length === 1 ? "Image uploaded." : `Images uploaded: ${files.length}.` };
}

/** Main image, move left/right. */
export async function arrangeImage(imageId: string, change: "primary" | "earlier" | "later"): Promise<void> {
  const actor = await requireAdmin();
  const image = await db.productImage.findUnique({ where: { id: imageId } });
  if (!image) return;
  const productId = image.productModelId;

  if (change === "primary") {
    await db.$transaction([
      db.productImage.updateMany({ where: { productModelId: productId }, data: { isPrimary: false } }),
      db.productImage.update({ where: { id: imageId }, data: { isPrimary: true } }),
    ]);
  } else {
    const images = await db.productImage.findMany({
      where: { productModelId: productId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });
    const index = images.findIndex((i) => i.id === imageId);
    const target = change === "earlier" ? index - 1 : index + 1;
    if (target < 0 || target >= images.length) return;
    [images[index], images[target]] = [images[target], images[index]];
    // We renumber all images in order (0, 1, 2...), so the order is always clear.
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
  revalidatePath(productPath(productId));
}

export async function setImageAlt(imageId: string, formData: FormData): Promise<void> {
  const actor = await requireAdmin();
  const image = await db.productImage.findUnique({ where: { id: imageId } });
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
  revalidatePath(productPath(image.productModelId));
}

export async function deleteImage(imageId: string): Promise<void> {
  const actor = await requireAdmin();
  const image = await db.productImage.findUnique({ where: { id: imageId } });
  if (!image) return;

  await db.productImage.delete({ where: { id: imageId } });
  if (image.isPrimary) {
    // The main image was deleted: the next one becomes the main image.
    const next = await db.productImage.findFirst({
      where: { productModelId: image.productModelId },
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
    before: { productModelId: image.productModelId, fileId: image.fileId },
    ipAddress: await clientIp(),
  });
  revalidatePath(productPath(image.productModelId));
}

// ---------------------------------------------------------------------------
// Brand logo, category image, device cover, part image, main news image
// and home page background (one image each)
// ---------------------------------------------------------------------------

type Owner = { kind: "Brand" | "Category" | "ProductModel" | "SparePart" | "HomeSlide" | "HomeHero"; id: string };

async function currentFileId(owner: Owner): Promise<string | null | undefined> {
  switch (owner.kind) {
    case "Brand":
      return (await db.brand.findUnique({ where: { id: owner.id }, select: { logoFileId: true } }))?.logoFileId;
    case "Category":
      return (await db.category.findUnique({ where: { id: owner.id }, select: { imageFileId: true } }))?.imageFileId;
    case "ProductModel":
      return (await db.productModel.findUnique({ where: { id: owner.id }, select: { coverFileId: true } }))
        ?.coverFileId;
    case "SparePart":
      return (await db.sparePart.findUnique({ where: { id: owner.id }, select: { imageFileId: true } }))?.imageFileId;
    case "HomeSlide":
      return (await db.homeSlide.findUnique({ where: { id: owner.id }, select: { imageFileId: true } }))?.imageFileId;
    case "HomeHero":
      // The settings row may not exist yet: then there is no background (null), not "not found".
      return (
        (await db.homeSettings.findUnique({ where: { id: HOME_SETTINGS_ID }, select: { heroImageFileId: true } }))
          ?.heroImageFileId ?? null
      );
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
    case "SparePart":
      await db.sparePart.update({ where: { id: owner.id }, data: { imageFileId: fileId } });
      break;
    case "HomeSlide":
      await db.homeSlide.update({ where: { id: owner.id }, data: { imageFileId: fileId } });
      break;
    case "HomeHero":
      await db.homeSettings.upsert({
        where: { id: HOME_SETTINGS_ID },
        create: { id: HOME_SETTINGS_ID, heroImageFileId: fileId },
        update: { heroImageFileId: fileId },
      });
      break;
  }
}

const OWNER_PATHS: Record<Owner["kind"], string> = {
  Brand: "/admin/brands",
  Category: "/admin/categories",
  ProductModel: "/admin/products",
  SparePart: "/admin/parts",
  HomeSlide: "/admin/slides",
  HomeHero: "/admin/slides",
};

function revalidateOwner(owner: Owner) {
  if (owner.kind === "HomeHero") {
    revalidatePath(OWNER_PATHS.HomeHero);
    revalidatePath("/");
    return;
  }
  revalidatePath(`${OWNER_PATHS[owner.kind]}/${owner.id}`);
  // News shows up in the slide list, on the home page and on the news page.
  if (owner.kind === "HomeSlide") {
    revalidateNews(owner.id);
  }
}

function revalidateNews(slideId: string) {
  revalidatePath(OWNER_PATHS.HomeSlide);
  revalidatePath(`${OWNER_PATHS.HomeSlide}/${slideId}`);
  revalidatePath("/");
  revalidatePath("/news");
  revalidatePath(`/news/${slideId}`);
}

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
  revalidateOwner(owner);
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
  revalidateOwner(owner);
}

// ---------------------------------------------------------------------------
// News gallery (extra images on the news page)
// ---------------------------------------------------------------------------

export async function uploadNewsImages(slideId: string, _prev: UploadState, formData: FormData): Promise<UploadState> {
  const actor = await requireAdmin();
  const slide = await db.homeSlide.findUnique({
    where: { id: slideId },
    select: { id: true, images: { select: { sortOrder: true } } },
  });
  if (!slide) return { error: "This slide no longer exists." };

  const files = await readImages(formData, "images");
  if ("error" in files) return files;

  let sortOrder = Math.max(-1, ...slide.images.map((i) => i.sortOrder)) + 1;
  for (const file of files) {
    const stored = await storeImage(file, actor.id);
    const image = await db.homeSlideImage.create({ data: { homeSlideId: slideId, fileId: stored.id, sortOrder: sortOrder++ } });
    await writeAudit({
      action: "CREATE",
      entityType: "HomeSlideImage",
      entityId: image.id,
      actorId: actor.id,
      after: { homeSlideId: slideId, fileId: stored.id, name: stored.originalName },
      ipAddress: await clientIp(),
    });
  }

  revalidateNews(slideId);
  return { success: files.length === 1 ? "Image uploaded." : `Images uploaded: ${files.length}.` };
}

/** Moves a gallery image left/right. */
export async function moveNewsImage(imageId: string, change: "earlier" | "later"): Promise<void> {
  await requireAdmin();
  const image = await db.homeSlideImage.findUnique({ where: { id: imageId }, select: { homeSlideId: true } });
  if (!image) return;
  const images = await db.homeSlideImage.findMany({
    where: { homeSlideId: image.homeSlideId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  const index = images.findIndex((i) => i.id === imageId);
  const target = change === "earlier" ? index - 1 : index + 1;
  if (target < 0 || target >= images.length) return;
  [images[index], images[target]] = [images[target], images[index]];
  await db.$transaction(
    images.map((i, position) => db.homeSlideImage.update({ where: { id: i.id }, data: { sortOrder: position } })),
  );
  revalidateNews(image.homeSlideId);
}

export async function deleteNewsImage(imageId: string): Promise<void> {
  const actor = await requireAdmin();
  const image = await db.homeSlideImage.findUnique({ where: { id: imageId } });
  if (!image) return;
  await db.homeSlideImage.delete({ where: { id: imageId } });
  await releaseFile(image.fileId);
  await writeAudit({
    action: "DELETE",
    entityType: "HomeSlideImage",
    entityId: imageId,
    actorId: actor.id,
    before: { homeSlideId: image.homeSlideId, fileId: image.fileId },
    ipAddress: await clientIp(),
  });
  revalidateNews(image.homeSlideId);
}
