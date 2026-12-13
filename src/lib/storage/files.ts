// Čuvanje i brisanje fajlova zajedno sa redom u tabeli StoredFile.
import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { deleteObject, putObject } from "./storage";
import { detectDocumentType, detectImageType } from "./file-type";

/**
 * Čuva fajl i vraća njegov StoredFile. Ako je potpuno isti fajl (isti sha256) već ubačen,
 * vraća postojeći zapis umesto da ga čuva dvaput.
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

/** Čuva sliku. Proveru (checkImage) radi pozivalac. */
export async function storeImage(file: File, uploadedById: string) {
  const body = Buffer.from(await file.arrayBuffer());
  const type = detectImageType(body);
  if (!type) throw new Error("Not an image");
  return storeFile(file, body, type, "images", uploadedById);
}

/** Čuva PDF ili DOCX. Proveru (checkDocument) radi pozivalac. */
export async function storeDocument(file: File, uploadedById: string) {
  const body = Buffer.from(await file.arrayBuffer());
  const type = detectDocumentType(body, file.name);
  if (!type) throw new Error("Not a document");
  return storeFile(file, body, type, "documents", uploadedById);
}

/** Čuva PDF crtež. Proveru (checkDocument + da je PDF) radi pozivalac. */
export async function storeDrawingPdf(file: File, uploadedById: string) {
  const body = Buffer.from(await file.arrayBuffer());
  const type = detectDocumentType(body, file.name);
  if (type?.extension !== "pdf") throw new Error("Not a PDF");
  return storeFile(file, body, type, "drawings", uploadedById);
}

/** Čuva već očišćen SVG crtež (vidi sanitizeSvg). */
export async function storeDrawingSvg(file: File, cleanSvg: string, uploadedById: string) {
  const body = Buffer.from(cleanSvg, "utf8");
  return storeFile(file, body, { mimeType: "image/svg+xml", extension: "svg" }, "drawings", uploadedById);
}

/**
 * Briše fajl ako ga više ništa ne koristi (nijedna slika uređaja, logo, slika kategorije, cover uređaja, slika dela, verzija dokumenta ni crtež).
 * Zovi posle uklanjanja veze. Isti fajl može biti korišćen na više mesta (vidi storeImage).
 */
export async function releaseFile(fileId: string): Promise<void> {
  const file = await db.storedFile.findUnique({
    where: { id: fileId },
    select: {
      storageKey: true,
      _count: { select: { productImages: true, brandLogos: true, categoryImages: true, documentVersions: true, productCovers: true, partImages: true, drawingPdfs: true, drawingSvgs: true } },
    },
  });
  if (!file) return;
  const counts = Object.values(file._count);
  if (counts.some((count) => count > 0)) return;
  await db.storedFile.delete({ where: { id: fileId } });
  await deleteObject(file.storageKey);
}

/** Oslobađa PDF i SVG fajl crteža (posle brisanja crteža). */
export async function releaseDrawingFiles(drawing: { pdfFileId: string | null; svgFileId: string | null }): Promise<void> {
  if (drawing.pdfFileId) await releaseFile(drawing.pdfFileId);
  if (drawing.svgFileId) await releaseFile(drawing.svgFileId);
}
