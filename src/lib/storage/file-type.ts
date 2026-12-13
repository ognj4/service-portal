// Prepoznavanje vrste fajla po prvim bajtovima ("magični brojevi"), a ne po nazivu.
// Naziv i tip koji šalje browser mogu da se lažiraju; sadržaj fajla ne može tako lako.
// Čiste funkcije, bez Node-a i baze, pa se lako testiraju.

export type ImageType = { mimeType: string; extension: string };

const IMAGE_TYPES: { mimeType: string; extension: string; matches: (b: Uint8Array) => boolean }[] = [
  { mimeType: "image/jpeg", extension: "jpg", matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mimeType: "image/png",
    extension: "png",
    matches: (b) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v),
  },
  {
    mimeType: "image/webp",
    extension: "webp",
    matches: (b) =>
      String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP",
  },
];

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB po slici
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";

/** Vrsta slike ili null ako fajl nije JPG, PNG ni WebP. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  const found = IMAGE_TYPES.find((t) => t.matches(bytes));
  return found ? { mimeType: found.mimeType, extension: found.extension } : null;
}

/** Proverava sliku pre čuvanja. Vraća poruku o grešci ili null. */
export function checkImage(name: string, size: number, bytes: Uint8Array): string | null {
  if (size === 0) return `${name} is empty.`;
  if (size > MAX_IMAGE_BYTES) return `${name} is larger than 10 MB.`;
  if (!detectImageType(bytes)) return `${name} is not a JPG, PNG or WebP image.`;
  return null;
}

// ---------------------------------------------------------------------------
// Dokumenti: PDF i Word (DOCX)
// ---------------------------------------------------------------------------

export type DocumentFileType = { mimeType: string; extension: "pdf" | "docx" };

export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024; // 50 MB po fajlu
export const DOCUMENT_ACCEPT =
  ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/**
 * PDF prepoznajemo po "%PDF-" na početku. DOCX je ZIP arhiva ("PK"), pa za njega
 * tražimo i nastavak .docx u nazivu (drugi ZIP fajlovi, npr. .zip ili .xlsx, ne prolaze).
 */
export function detectDocumentType(bytes: Uint8Array, name: string): DocumentFileType | null {
  const head = String.fromCharCode(...bytes.slice(0, 5));
  if (head === "%PDF-") return { mimeType: "application/pdf", extension: "pdf" };
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (isZip && name.toLowerCase().endsWith(".docx")) return { mimeType: DOCX_MIME, extension: "docx" };
  return null;
}

/** Proverava dokument pre čuvanja. Vraća poruku o grešci ili null. */
export function checkDocument(name: string, size: number, bytes: Uint8Array): string | null {
  if (size === 0) return `${name} is empty.`;
  if (size > MAX_DOCUMENT_BYTES) return `${name} is larger than 50 MB.`;
  if (!detectDocumentType(bytes, name)) return `${name} is not a PDF or Word (DOCX) file.`;
  return null;
}

/** Veličina fajla za prikaz: "850 KB", "12.4 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
