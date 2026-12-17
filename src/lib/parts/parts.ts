// Rezervni delovi: provera unosa iz formi, zamenski delovi i redosled pozicija.
// Čiste funkcije (bez baze), da bi se lako testirale.
import * as z from "zod";
import type { PartStatus } from "@/generated/prisma/enums";
import type { MessageKey } from "@/lib/i18n/translate";
import { translationKeys, translationShape } from "@/lib/i18n/translation-fields";

export const PART_STATUS_LABELS = {
  ACTIVE: "Active",
  DISCONTINUED: "Discontinued",
  ARCHIVED: "Archived",
} as const satisfies Record<PartStatus, MessageKey>;

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} is too long.` })
    .transform((v) => v || null);

/** Šifra dela: bez razmaka na krajevima, velika slova (pretraga ne zavisi od veličine slova). */
export const partNumberSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(1, { error: "Part number is required." })
  .max(50, { error: "Part number is too long." });

export const PartSchema = z.object({
  partNumber: partNumberSchema,
  name: z.string().trim().min(1, { error: "Name is required." }).max(200, { error: "Name is too long." }),
  description: optionalText("Description", 2000),
  oemPartNumber: optionalText("OEM part number", 50),
  oemManufacturer: optionalText("OEM manufacturer", 100),
  // Uređaji kojima deo odgovara, slobodan tekst (i stare mašine koje nisu u portalu).
  compatibleWith: optionalText("Compatible with", 2000),
  status: z.enum(["ACTIVE", "DISCONTINUED", "ARCHIVED"], { error: "Select a status." }),
  // Šifra zamenskog dela; server je pretvara u ID.
  replacementPartNumber: z.string().trim().toUpperCase().max(50, { error: "Part number is too long." }),
  supersessionNote: optionalText("Note", 500),
  // Kategorija dela (podgrupa) za stranicu "Svi delovi"; prazno = bez kategorije.
  partCategoryId: z
    .string()
    .trim()
    .default("")
    .transform((v) => v || null),
  ...translationShape({ name: 200, description: 2000 }),
});

export const PART_TRANSLATED = ["name", "description"] as const;

export const PART_FIELDS = [
  "partNumber",
  "name",
  "description",
  "oemPartNumber",
  "oemManufacturer",
  "compatibleWith",
  "status",
  "replacementPartNumber",
  "supersessionNote",
  "partCategoryId",
  ...translationKeys(PART_TRANSLATED),
] as const;

const positionSchema = z
  .string()
  .trim()
  .max(20, { error: "Position is too long." })
  .transform((v) => v || null);

const quantitySchema = z.coerce
  .number({ error: "Enter a whole number." })
  .int({ error: "Enter a whole number." })
  .min(1, { error: "Quantity must be 1 or more." })
  .max(9999, { error: "Quantity is too large." });

/** Red tabele delova uređaja: pozicija, količina, revizija (prazno = sve) i napomena. */
export const ProductPartRowSchema = z.object({
  position: positionSchema,
  quantity: quantitySchema,
  revisionId: z.string().transform((v) => v || null),
  drawingId: z.string().transform((v) => v || null),
  notes: optionalText("Notes", 500),
});

export const PRODUCT_PART_ROW_FIELDS = ["position", "quantity", "revisionId", "drawingId", "notes"] as const;

/** Novi red: još i šifra dela, a naziv samo ako deo sa tom šifrom još ne postoji. */
export const NewProductPartSchema = ProductPartRowSchema.extend({
  partNumber: partNumberSchema,
  name: z.string().trim().max(200, { error: "Name is too long." }),
});

export const NEW_PRODUCT_PART_FIELDS = [...PRODUCT_PART_ROW_FIELDS, "partNumber", "name"] as const;

/**
 * Redovi koji pripadaju crtežu. Ako uređaj ima samo jedan crtež, na njemu su i redovi
 * kojima crtež nije izabran.
 */
export function rowsForDrawing<R extends { drawingId: string | null }>(rows: R[], drawingId: string, drawingCount: number): R[] {
  return rows.filter((row) => row.drawingId === drawingId || (drawingCount === 1 && row.drawingId === null));
}

/** Redovi koji važe za izabranu reviziju: oni bez revizije i oni baš za nju. Bez izbora: svi. */
export function rowsForRevision<R extends { productRevisionId: string | null }>(rows: R[], revisionId: string | null): R[] {
  if (!revisionId) return rows;
  return rows.filter((row) => row.productRevisionId === null || row.productRevisionId === revisionId);
}

type Superseded = { id: string; replacedById: string | null };

/**
 * Da li deo sme da dobije ovaj zamenski deo. Ne sme sam sebe, ni deo koji je (preko lanca
 * zamena) već zamenjen njime: to bi napravilo krug A → B → A.
 */
export function canReplace(parts: Superseded[], partId: string, replacementId: string): boolean {
  if (partId === replacementId) return false;
  const byId = new Map(parts.map((p) => [p.id, p]));
  const seen = new Set<string>();
  let current = byId.get(replacementId);
  while (current?.replacedById && !seen.has(current.id)) {
    if (current.replacedById === partId) return false;
    seen.add(current.id);
    current = byId.get(current.replacedById);
  }
  return true;
}

/** Redosled pozicija kao na crtežu: 2, 10, 10a, 11 (brojevi po vrednosti, ne kao tekst). */
export function comparePositions(a: string, b: string): number {
  return a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });
}
