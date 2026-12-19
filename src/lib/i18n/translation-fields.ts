// Content translation fields in admin forms: "name" comes with "nameEn" and "nameSl".
// An empty field means there is no translation, so the user sees the Serbian original.
import * as z from "zod";

export const TRANSLATION_SUFFIXES = ["En", "Sl"] as const;
export type TranslationSuffix = (typeof TRANSLATION_SUFFIXES)[number];

type TranslationKey<F extends string> = `${F}${TranslationSuffix}`;

/** ["name", "description"] → ["nameEn", "nameSl", "descriptionEn", "descriptionSl"] */
export function translationKeys<const F extends string>(fields: readonly F[]): TranslationKey<F>[] {
  return fields.flatMap((field) => TRANSLATION_SUFFIXES.map((suffix) => `${field}${suffix}` as TranslationKey<F>));
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Use at most ${max} characters.` })
    .transform((value) => value || null)
    // A field the form doesn't send (undefined) doesn't change the existing translation.
    .optional();

/** Zod fields for translations: { name: 100 } → { nameEn: text or null, nameSl: text or null }. */
export function translationShape<const F extends string>(limits: Record<F, number>) {
  return Object.fromEntries(
    (Object.entries(limits) as [F, number][]).flatMap(([field, max]) =>
      TRANSLATION_SUFFIXES.map((suffix) => [`${field}${suffix}`, optionalText(max)]),
    ),
  ) as { [K in TranslationKey<F>]: ReturnType<typeof optionalText> };
}

/** Initial form values from a database record (null → ""). */
export function translationValues<const F extends string>(
  fields: readonly F[],
  record: Partial<Record<string, unknown>> | null | undefined,
): Record<TranslationKey<F>, string> {
  return Object.fromEntries(
    translationKeys(fields).map((key) => [key, typeof record?.[key] === "string" ? (record[key] as string) : ""]),
  ) as Record<TranslationKey<F>, string>;
}
