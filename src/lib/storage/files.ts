// Čuvanje i brisanje fajlova zajedno sa redom u tabeli StoredFile.
import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { deleteObject, putObject } from "./storage";
import { detectImageType } from "./file-type";

/**
 * Čuva sliku i vraća njen StoredFile. Ako je potpuno ista slika (isti sha256) već ubačena,
 * vraća postojeći zapis umesto da je čuva dvaput. Proveru (checkImage) radi pozivalac.
 */
export async function storeImage(file: File, uploadedById: string) {
  const body = Buffer.from(await file.arrayBuffer());
  const type = detectImageType(body);
  if (!type) throw new Error("Not an image");
  const sha256 = createHash("sha256").update(body).digest("hex");

  const existing = await db.storedFile.findFirst({ where: { sha256, sizeBytes: body.length } });
  if (existing) return existing;

  const now = new Date();
  const id = crypto.randomUUID();
  const storageKey = `images/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${id}.${type.extension}`;
  await putObject(storageKey, body, type.mimeType);
  return db.storedFile.create({
    data: {
      storageKey,
      originalName: file.name.slice(0, 255) || `image.${type.extension}`,
      mimeType: type.mimeType,
      sizeBytes: body.length,
      sha256,
      uploadedById,
    },
  });
}

/**
 * Briše fajl ako ga više ništa ne koristi (nijedna slika uređaja, logo ni slika kategorije).
 * Zovi posle uklanjanja veze. Isti fajl može biti korišćen na više mesta (vidi storeImage).
 */
export async function releaseFile(fileId: string): Promise<void> {
  const file = await db.storedFile.findUnique({
    where: { id: fileId },
    select: {
      storageKey: true,
      _count: { select: { productImages: true, brandLogos: true, categoryImages: true } },
    },
  });
  if (!file) return;
  const { productImages, brandLogos, categoryImages } = file._count;
  if (productImages + brandLogos + categoryImages > 0) return;
  await db.storedFile.delete({ where: { id: fileId } });
  await deleteObject(file.storageKey);
}
