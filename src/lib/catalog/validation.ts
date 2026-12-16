// Pravila za forme brenda i kategorije (Zod). Ista pravila važe na serveru bez obzira šta browser pošalje.
import * as z from "zod";
import { SLUG_PATTERN, slugify } from "./slug";
import { translationKeys, translationShape } from "@/lib/i18n/translation-fields";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Use at most ${max} characters.` })
    .transform((value) => value || null);

const CatalogItemFields = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "Name is required." })
    .max(100, { error: "Name is too long." }),
  // Prazan slug znači: napravi ga od naziva.
  slug: z.string().trim().toLowerCase(),
  description: optionalText(2000),
  sortOrder: z.coerce
    .number({ error: "Enter a whole number." })
    .int({ error: "Enter a whole number." })
    .min(0, { error: "Use 0 or more." })
    .max(100000, { error: "Number is too large." }),
});

const withSlug = <T extends { name: string; slug: string }>(data: T): T => ({
  ...data,
  slug: data.slug || slugify(data.name),
});
const validSlug: [(data: { slug: string }) => boolean, { error: string; path: string[] }] = [
  (data) => SLUG_PATTERN.test(data.slug),
  { error: "Use only lowercase letters, numbers and dashes (for example: cordless-drills).", path: ["slug"] },
];

// Naziv brenda se ne prevodi (ime firme), samo opis.
export const BRAND_TRANSLATED = ["description"] as const;
export const CATEGORY_TRANSLATED = ["name", "description"] as const;

export const BrandSchema = CatalogItemFields.extend(translationShape({ description: 2000 }))
  .transform(withSlug)
  .refine(...validSlug);

export const CategorySchema = z
  .object({
    // Na vrhu stabla (bez roditelja) brend je obavezan; podkategorija uzima brend od roditelja.
    brandId: z
      .string()
      .trim()
      .transform((value) => value || null),
    parentId: z
      .string()
      .trim()
      .transform((value) => value || null),
  })
  .and(
    CatalogItemFields.extend(translationShape({ name: 100, description: 2000 }))
      .transform(withSlug)
      .refine(...validSlug),
  );

export const CATALOG_FIELDS = ["name", "slug", "description", "sortOrder"] as const;
export const BRAND_FIELDS = [...CATALOG_FIELDS, ...translationKeys(BRAND_TRANSLATED)];
export const CATEGORY_FIELDS = [...CATALOG_FIELDS, ...translationKeys(CATEGORY_TRANSLATED), "brandId", "parentId"];
