// Spare parts: form checks, replacement parts and position order.
// Pure functions (no database), so they are easy to test.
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

/** Part number: trimmed, upper case (search doesn't depend on case). */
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
  // Devices the part fits, free text (including old machines that aren't in the portal).
  compatibleWith: optionalText("Compatible with", 2000),
  status: z.enum(["ACTIVE", "DISCONTINUED", "ARCHIVED"], { error: "Select a status." }),
  // Part number of the replacement part; the server turns it into an ID.
  replacementPartNumber: z.string().trim().toUpperCase().max(50, { error: "Part number is too long." }),
  supersessionNote: optionalText("Note", 500),
  // Part category (subgroup) for the "All parts" page; empty = no category.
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

/** Device parts table row: position, quantity, revision (empty = all) and note. */
export const ProductPartRowSchema = z.object({
  position: positionSchema,
  quantity: quantitySchema,
  revisionId: z.string().transform((v) => v || null),
  drawingId: z.string().transform((v) => v || null),
  notes: optionalText("Notes", 500),
});

export const PRODUCT_PART_ROW_FIELDS = ["position", "quantity", "revisionId", "drawingId", "notes"] as const;

/** New row: also the part number, and a name only if no part with that number exists yet. */
export const NewProductPartSchema = ProductPartRowSchema.extend({
  partNumber: partNumberSchema,
  name: z.string().trim().max(200, { error: "Name is too long." }),
});

export const NEW_PRODUCT_PART_FIELDS = [...PRODUCT_PART_ROW_FIELDS, "partNumber", "name"] as const;

/**
 * Rows that belong to a drawing. If the device has only one drawing, rows with no drawing
 * selected are on it too.
 */
export function rowsForDrawing<R extends { drawingId: string | null }>(rows: R[], drawingId: string, drawingCount: number): R[] {
  return rows.filter((row) => row.drawingId === drawingId || (drawingCount === 1 && row.drawingId === null));
}

/** Rows for the selected revision: those without a revision and those for exactly that one. Nothing selected: all. */
export function rowsForRevision<R extends { productRevisionId: string | null }>(rows: R[], revisionId: string | null): R[] {
  if (!revisionId) return rows;
  return rows.filter((row) => row.productRevisionId === null || row.productRevisionId === revisionId);
}

type Superseded = { id: string; replacedById: string | null };

/**
 * Whether a part can get this replacement part. Not itself, and not a part that is (through a chain
 * of replacements) already replaced by it: that would make a loop A → B → A.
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

/** Position order as on the drawing: 2, 10, 10a, 11 (numbers by value, not as text). */
export function comparePositions(a: string, b: string): number {
  return a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });
}
