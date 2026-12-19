// Translating database content (device, category, part names...).
// Serbian is in the main column (name), translations in nameEn and nameSl. An empty translation = Serbian.
// contentDb (src/lib/db.ts) uses these functions: they add the translation column for the current language to the query,
// and replace the main value with the translation in the result. Admin uses plain db and always sees the Serbian original.
import type { Locale } from "./config";
import { RELATIONS, TRANSLATED } from "./content-schema";

type Suffix = "En" | "Sl";
type Args = Record<string, unknown>;

/** Translation column suffix for a language; null for Serbian (nothing to translate). */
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

/** Query arguments with the translation columns added (in select and nested select/include). */
export function expandArgs(model: string, args: Args | undefined, suffix: Suffix): Args {
  if (!args) return {};
  let out = args;
  if (isObject(args.select)) out = { ...out, select: expandSelect(model, args.select, suffix) };
  if (isObject(args.include)) out = { ...out, include: expandInclude(model, args.include, suffix) };
  return out;
}

/** In the result (and all nested objects) replace name with nameEn/nameSl when a translation exists. */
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

/** Translated field value: obj.name in Serbian, obj.nameEn/obj.nameSl if it exists. */
export function translated<T extends Record<string, unknown>>(obj: T, field: keyof T & string, locale: Locale): string {
  const suffix = translationSuffix(locale);
  const value = suffix ? obj[`${field}${suffix}`] : undefined;
  return typeof value === "string" && value.trim() ? value : String(obj[field] ?? "");
}
