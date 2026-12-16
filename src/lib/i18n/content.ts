// Prevod sadržaja iz baze (nazivi uređaja, kategorija, delova...).
// Srpski je u glavnoj koloni (name), prevodi u nameEn i nameSl. Prazan prevod = srpski.
// Ove funkcije koristi contentDb (src/lib/db.ts): upitu dodaju kolonu prevoda za trenutni jezik,
// a u rezultatu glavnu vrednost zamene prevodom. Admin koristi običan db i uvek vidi srpski original.
import type { Locale } from "./config";
import { RELATIONS, TRANSLATED } from "./content-schema";

type Suffix = "En" | "Sl";
type Args = Record<string, unknown>;

/** Sufiks kolone prevoda za jezik; null za srpski (nema šta da se prevodi). */
export function translationSuffix(locale: Locale): Suffix | null {
  return locale === "en" ? "En" : locale === "sl" ? "Sl" : null;
}

const isObject = (value: unknown): value is Args =>
  typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Date);

function expandSelect(model: string, select: Args, suffix: Suffix): Args {
  const out: Args = { ...select };
  for (const [key, value] of Object.entries(select)) {
    if (value === true && TRANSLATED[model]?.includes(key)) {
      out[`${key}${suffix}`] = true;
    } else if (isObject(value) && RELATIONS[model]?.[key]) {
      out[key] = expandArgs(RELATIONS[model][key], value, suffix);
    }
  }
  return out;
}

function expandInclude(model: string, include: Args, suffix: Suffix): Args {
  const out: Args = { ...include };
  for (const [key, value] of Object.entries(include)) {
    if (isObject(value) && RELATIONS[model]?.[key]) out[key] = expandArgs(RELATIONS[model][key], value, suffix);
  }
  return out;
}

/** Argumenti upita sa dodatim kolonama prevoda (u select-u i ugnježdenim select/include). */
export function expandArgs(model: string, args: Args | undefined, suffix: Suffix): Args {
  if (!args) return {};
  let out = args;
  if (isObject(args.select)) out = { ...out, select: expandSelect(model, args.select, suffix) };
  if (isObject(args.include)) out = { ...out, include: expandInclude(model, args.include, suffix) };
  return out;
}

/** U rezultatu (i svim ugnježdenim objektima) zameni name sa nameEn/nameSl kad prevod postoji. */
export function applyTranslations<T>(value: T, suffix: Suffix): T {
  if (Array.isArray(value)) {
    for (const item of value) applyTranslations(item, suffix);
  } else if (isObject(value)) {
    for (const key of Object.keys(value)) {
      const item = value[key];
      if (key.endsWith(suffix) && typeof item === "string" && item.trim()) {
        const base = key.slice(0, -suffix.length);
        if (base in value) (value as Args)[base] = item;
      } else if (typeof item === "object" && item !== null) {
        applyTranslations(item, suffix);
      }
    }
  }
  return value;
}

/** Prevedena vrednost polja: obj.name na srpskom, obj.nameEn/obj.nameSl ako postoji. */
export function translated<T extends Record<string, unknown>>(obj: T, field: keyof T & string, locale: Locale): string {
  const suffix = translationSuffix(locale);
  const value = suffix ? obj[`${field}${suffix}`] : undefined;
  return typeof value === "string" && value.trim() ? value : String(obj[field] ?? "");
}
