// Pravila za uređaje i revizije (Zod i čiste funkcije, bez baze), da bi se lako testirala.
import * as z from "zod";
import type { LifecycleStatus, PublishStatus } from "@/generated/prisma/enums";
import type { MessageKey } from "@/lib/i18n/translate";
import { translationKeys, translationShape } from "@/lib/i18n/translation-fields";

export const PUBLISH_LABELS = {
  DRAFT: "Draft",
  PUBLISHED: "Published",
  ARCHIVED: "Archived",
} as const satisfies Record<PublishStatus, MessageKey>;

export const LIFECYCLE_LABELS = {
  ACTIVE: "Active",
  DISCONTINUED: "Discontinued",
} as const satisfies Record<LifecycleStatus, MessageKey>;

const required = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, { error: `${label} is required.` })
    .max(max, { error: `${label} is too long.` });

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Use at most ${max} characters.` })
    .transform((value) => value || null);

export const ProductSchema = z.object({
  brandId: z.string().min(1, { error: "Select a brand." }),
  name: required("Name", 200),
  modelDesignation: required("Model designation", 100),
  articleNumber: required("Article number", 100),
  description: optional(5000),
  oemDesignation: optional(100),
  oemManufacturer: optional(200),
  ean: z
    .string()
    .trim()
    .regex(/^(\d{8}|\d{12,14})?$/, { error: "EAN has 8, 12, 13 or 14 digits." })
    .transform((value) => value || null),
  lifecycleStatus: z.enum(["ACTIVE", "DISCONTINUED"], { error: "Select a status." }),
  ...translationShape({ name: 200, description: 5000 }),
});

export const PRODUCT_TRANSLATED = ["name", "description"] as const;

export const PRODUCT_FIELDS = [
  "brandId",
  "name",
  "modelDesignation",
  "articleNumber",
  "description",
  "oemDesignation",
  "oemManufacturer",
  "ean",
  "lifecycleStatus",
  ...translationKeys(PRODUCT_TRANSLATED),
] as const;

const year = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (!value) return null;
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1950 || number > 2100) {
      ctx.addIssue({ code: "custom", message: "Enter a year between 1950 and 2100." });
      return z.NEVER;
    }
    return number;
  });

export const RevisionSchema = z
  .object({
    label: required("Label", 50),
    yearFrom: year,
    yearTo: year,
    notes: optional(2000),
    sortOrder: z.coerce
      .number({ error: "Enter a whole number." })
      .int({ error: "Enter a whole number." })
      .min(0, { error: "Use 0 or more." })
      .max(100000, { error: "Number is too large." }),
    publishStatus: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"], { error: "Select a status." }),
    lifecycleStatus: z.enum(["ACTIVE", "DISCONTINUED"], { error: "Select a status." }),
  })
  .refine((r) => r.yearFrom === null || r.yearTo === null || r.yearFrom <= r.yearTo, {
    error: "The end year must not be before the start year.",
    path: ["yearTo"],
  });

export const REVISION_FIELDS = [
  "label",
  "yearFrom",
  "yearTo",
  "notes",
  "sortOrder",
  "publishStatus",
  "lifecycleStatus",
] as const;

/** Kratak opis godina revizije: "2020–2022", "from 2022", "until 2021" ili "". */
export function yearRange(from: number | null, to: number | null): string {
  if (from && to) return from === to ? String(from) : `${from}–${to}`;
  if (from) return `from ${from}`;
  if (to) return `until ${to}`;
  return "";
}

/**
 * Provera izabranih kategorija uređaja. Sve moraju biti kategorije njegovog brenda,
 * bar jedna mora biti izabrana, a glavna (primary) mora biti među izabranima.
 * Vraća poruku o grešci ili null.
 */
export function checkProductCategories(
  selectedIds: string[],
  primaryId: string | null,
  brandCategoryIds: Set<string>,
): string | null {
  if (selectedIds.length === 0) return "Select at least one category.";
  if (selectedIds.some((id) => !brandCategoryIds.has(id))) {
    return "Categories must belong to the selected brand.";
  }
  if (!primaryId || !selectedIds.includes(primaryId)) {
    return "Mark one of the selected categories as the main one.";
  }
  return null;
}
