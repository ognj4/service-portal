// Slajdovi na početnoj: provera unosa iz admin forme. Čiste funkcije (bez baze), lako se testiraju.
import * as z from "zod";
import { translationKeys, translationShape } from "@/lib/i18n/translation-fields";

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} is too long.` })
    .transform((v) => v || null);

/** Link je ili adresa na portalu (počinje sa /) ili puna adresa (https://...). */
export function isSlideLink(value: string): boolean {
  if (value.startsWith("/")) return !value.startsWith("//");
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** Da li link vodi van portala (otvara se u novoj kartici). */
export function isExternalLink(value: string): boolean {
  return !value.startsWith("/");
}

export const HomeSlideSchema = z.object({
  title: z.string().trim().min(1, { error: "Title is required." }).max(120, { error: "Title is too long." }),
  text: optionalText("Text", 300),
  tag: optionalText("Tag", 30),
  ...translationShape({ title: 120, text: 300, tag: 30 }),
  linkUrl: z
    .string()
    .trim()
    .max(1000, { error: "Link is too long." })
    .refine((v) => v === "" || isSlideLink(v), { error: "Use a portal address like /products/... or a full https:// link." })
    .transform((v) => v || null),
  status: z.enum(["ACTIVE", "ARCHIVED"], { error: "Select a status." }),
  sortOrder: z.coerce.number({ error: "Enter a whole number." }).int({ error: "Enter a whole number." }).min(0).max(9999),
});

export const HOME_SLIDE_TRANSLATED = ["title", "text", "tag"] as const;
export const HOME_SLIDE_FIELDS = ["title", "text", "tag", "linkUrl", "status", "sortOrder", ...translationKeys(HOME_SLIDE_TRANSLATED)] as const;

/** Koliko slajdova najviše ide u slider (i koliko servisnih vesti kad admin slajdova nema). */
export const HOME_SLIDE_LIMIT = 6;
export const SERVICE_INFO_SLIDE_COUNT = 4;
