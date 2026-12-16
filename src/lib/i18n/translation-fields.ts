// Polja za prevod sadržaja u admin formama: uz "name" idu "nameEn" i "nameSl".
// Prazno polje znači da prevoda nema, pa korisnik vidi srpski original.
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
    // Polje koje forma ne šalje (undefined) ne menja postojeći prevod.
    .optional();

/** Zod polja za prevode: { name: 100 } → { nameEn: tekst ili null, nameSl: tekst ili null }. */
export function translationShape<const F extends string>(limits: Record<F, number>) {
  return Object.fromEntries(
    (Object.entries(limits) as [F, number][]).flatMap(([field, max]) =>
      TRANSLATION_SUFFIXES.map((suffix) => [`${field}${suffix}`, optionalText(max)]),
    ),
  ) as { [K in TranslationKey<F>]: ReturnType<typeof optionalText> };
}

/** Početne vrednosti za formu iz zapisa iz baze (null → ""). */
export function translationValues<const F extends string>(
  fields: readonly F[],
  record: Partial<Record<string, unknown>> | null | undefined,
): Record<TranslationKey<F>, string> {
  return Object.fromEntries(
    translationKeys(fields).map((key) => [key, typeof record?.[key] === "string" ? (record[key] as string) : ""]),
  ) as Record<TranslationKey<F>, string>;
}
