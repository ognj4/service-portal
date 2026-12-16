// Dokumenti: jezici, provera unosa iz formi i pomoćne funkcije. Čiste funkcije, lako se testiraju.
import * as z from "zod";
import { INTL_LOCALES, type Locale } from "@/lib/i18n/config";
import type { MessageKey } from "@/lib/i18n/translate";
import { translationKeys, translationShape } from "@/lib/i18n/translation-fields";

/** Jezici koje admin može da označi na dokumentu (jedan PDF može imati više jezika). */
export const LANGUAGES = {
  en: "English",
  sr: "Serbian",
  hr: "Croatian",
  bs: "Bosnian",
  me: "Montenegrin",
  sl: "Slovenian",
  mk: "Macedonian",
  sq: "Albanian",
  hu: "Hungarian",
  ro: "Romanian",
  bg: "Bulgarian",
  el: "Greek",
  de: "German",
  it: "Italian",
  fr: "French",
  es: "Spanish",
  cs: "Czech",
  sk: "Slovak",
  pl: "Polish",
} as const satisfies Record<string, MessageKey>;

export type LanguageCode = keyof typeof LANGUAGES;

export function isLanguageCode(code: string): code is LanguageCode {
  return Object.hasOwn(LANGUAGES, code);
}

/** "English, Serbian" iz ["en", "sr"], redom kao u listi LANGUAGES. */
export function languageNames(codes: string[], translate: (key: MessageKey) => string = (key) => key): string {
  return (Object.keys(LANGUAGES) as LanguageCode[])
    .filter((code) => codes.includes(code))
    .map((code) => translate(LANGUAGES[code]))
    .join(", ");
}

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} is too long.` })
    .transform((v) => v || null);

/**
 * Vidljivost iz forme: "PUBLIC" (svi) ili "INTERNAL" (zaposleni, serviseri i admini).
 * Forma servisera nema ovo polje: tada je undefined i vidljivost se ne menja.
 */
export const visibilityField = z
  .string()
  .optional()
  .transform((v) => (v === "PUBLIC" || v === "INTERNAL" ? v : undefined));

export const DocumentSchema = z.object({
  title: z.string().trim().min(1, { error: "Title is required." }).max(200, { error: "Title is too long." }),
  typeId: z.string().min(1, { error: "Select a document type." }),
  description: optionalText("Description", 2000),
  ...translationShape({ title: 200, description: 2000 }),
  market: optionalText("Market", 100),
  visibility: visibilityField,
  // Iz forme stiže kao "en,sr" (vidi documentFormValues).
  languages: z
    .string()
    .transform((v) => [...new Set(v.split(",").filter(Boolean))])
    .refine((codes) => codes.every(isLanguageCode), { error: "Unknown language." }),
});

export const DOCUMENT_TRANSLATED = ["title", "description"] as const;
export const DOCUMENT_FIELDS = ["title", "typeId", "description", "market", "visibility", ...translationKeys(DOCUMENT_TRANSLATED)] as const;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const VersionSchema = z.object({
  versionLabel: z
    .string()
    .trim()
    .min(1, { error: "Version is required, e.g. 1.0." })
    .max(50, { error: "Version is too long." }),
  issueDate: z
    .string()
    .trim()
    .refine((v) => v === "" || (DATE_PATTERN.test(v) && !Number.isNaN(Date.parse(v))), {
      error: "Enter a valid date.",
    })
    .transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null)),
  notes: optionalText("Notes", 1000),
});

export const VERSION_FIELDS = ["versionLabel", "issueDate", "notes"] as const;

/** Vrednosti forme dokumenta kao stringovi; jezici (više checkbox-ova) spojeni zarezom. */
export function documentFormValues(formData: FormData, fields: readonly string[]): Record<string, string> {
  const values = Object.fromEntries(fields.map((f) => [f, String(formData.get(f) ?? "")]));
  values.languages = formData.getAll("languages").map(String).join(",");
  return values;
}

export const DocumentTypeSchema = z.object({
  name: z.string().trim().min(1, { error: "Name is required." }).max(100, { error: "Name is too long." }),
  ...translationShape({ name: 100 }),
  sortOrder: z.coerce
    .number({ error: "Enter a whole number." })
    .int({ error: "Enter a whole number." })
    .min(0, { error: "Use 0 or more." })
    .max(100000, { error: "Number is too large." }),
});

/** Trenutna verzija dokumenta: poslednja ubačena. */
export function currentVersion<V extends { createdAt: Date }>(versions: V[]): V | undefined {
  return versions.reduce<V | undefined>((latest, v) => (!latest || v.createdAt > latest.createdAt ? v : latest), undefined);
}

/**
 * Dokumenti koji važe za izabranu reviziju: oni vezani za ceo uređaj (bez revizije)
 * i oni vezani baš za tu reviziju. Bez izabrane revizije: svi. Svaki dokument samo jednom.
 */
export function linksForRevision<L extends { documentId: string; productRevisionId: string | null }>(
  links: L[],
  revisionId: string | null | undefined,
): L[] {
  const seen = new Set<string>();
  return links.filter((link) => {
    const applies = !revisionId || link.productRevisionId === null || link.productRevisionId === revisionId;
    if (!applies || seen.has(link.documentId)) return false;
    seen.add(link.documentId);
    return true;
  });
}

/** Datum izdanja za prikaz, po jeziku: "12 Mar 2024", "12. mar 2024.". */
export function formatIssueDate(date: Date | null, locale: Locale = "en"): string {
  return date ? new Intl.DateTimeFormat(INTL_LOCALES[locale], { dateStyle: "medium", timeZone: "UTC" }).format(date) : "—";
}

/** Datum za polje <input type="date">: "2024-03-12". */
export function dateInputValue(date: Date | null): string {
  return date ? date.toISOString().slice(0, 10) : "";
}
