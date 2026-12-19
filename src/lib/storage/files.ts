// Saving and deleting files together with their row in the StoredFile table.
import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { deleteObject, putObject } from "./storage";
import { detectDocumentType, detectImageType } from "./file-type";

/**
 * Saves a file and returns its StoredFile. If the exact same file (same sha256) was already uploaded,
 * returns the existing record instead of saving it twice.
 */
async function storeFile(
  file: File,
  body: Buffer,
  type: { mimeType: string; extension: string },
  folder: "images" | "documents" | "drawings",
  uploadedById: string,
) {
  const sha256 = createHash("sha256").update(body).digest("hex");
  const existing = await db.storedFile.findFirst({ where: { sha256, sizeBytes: body.length } });
  if (existing) return existing;

  const now = new Date();
  const id = crypto.randomUUID();
  const storageKey = `${folder}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${id}.${type.extension}`;
  await putObject(storageKey, body, type.mimeType);
  return db.storedFile.create({
    data: {
      storageKey,
      originalName: file.name.slice(0, 255) || `file.${type.extension}`,
      mimeType: type.mimeType,
      sizeBytes: body.length,
      sha256,
      uploadedById,
    },
  });
}

/** Saves an image. The caller does the check (checkImage). */
export async function storeImage(file: File, uploadedById: string) {
  const body = Buffer.from(await file.arrayBuffer());
  const type = detectImageType(body);
  if (!type) throw new Error("Not an image");
  return storeFile(file, body, type, "images", uploadedById);
}

/** Saves a PDF or DOCX. The caller does the check (checkDocument). */
export async function storeDocument(file: File, uploadedById: string) {
  const body = Buffer.from(await file.arrayBuffer());
  const type = detectDocumentType(body, file.name);
  if (!type) throw new Error("Not a document");
  return storeFile(file, body, type, "documents", uploadedById);
}

/** Saves an already cleaned SVG drawing (see sanitizeSvg). */
export async function storeDrawingSvg(file: File, cleanSvg: string, uploadedById: string) {
  const body = Buffer.from(cleanSvg, "utf8");
  return storeFile(file, body, { mimeType: "image/svg+xml", extension: "svg" }, "drawings", uploadedById);
}

/**
 * Deletes the file if nothing uses it any more (no device image, logo, category image, device cover, part image, document version, drawing, news image, home background or problem report image).
 * Call after removing the link. The same file can be used in several places (see storeImage).
 */
export async function releaseFile(fileId: string): Promise<void> {
  const file = await db.storedFile.findUnique({
    where: { id: fileId },
    select: {
      storageKey: true,
      _count: { select: { productImages: true, brandLogos: true, categoryImages: true, documentVersions: true, productCovers: true, partImages: true, drawingSvgs: true, serviceInfos: true, homeSlides: true, homeSlideImages: true, homeHeroes: true, feedbackImages: true } },
    },
  });
  if (!file) return;
  const counts = Object.values(file._count);
  if (counts.some((count) => count > 0)) return;
  await db.storedFile.delete({ where: { id: fileId } });
  await deleteObject(file.storageKey);
}
