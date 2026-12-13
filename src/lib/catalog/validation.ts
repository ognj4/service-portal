// Pravila za forme brenda i kategorije (Zod). Ista pravila važe na serveru bez obzira šta browser pošalje.
import * as z from "zod";
import { SLUG_PATTERN, slugify } from "./slug";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Use at most ${max} characters.` })
    .transform((value) => value || null);

const CatalogItemSchema = z
  .object({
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
  })
  .transform((data) => ({ ...data, slug: data.slug || slugify(data.name) }))
  .refine((data) => SLUG_PATTERN.test(data.slug), {
    error: "Use only lowercase letters, numbers and dashes (for example: cordless-drills).",
    path: ["slug"],
  });

export const BrandSchema = CatalogItemSchema;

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
  .and(CatalogItemSchema);

export const CATALOG_FIELDS = ["name", "slug", "description", "sortOrder"] as const;
