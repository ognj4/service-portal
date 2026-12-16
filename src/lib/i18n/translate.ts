// Prevođenje teksta sajta. Isti kod radi i na serveru (getT) i u browseru (useT).
//   t("Sign out")                              → "Odjava"
//   t("Showing {from}–{to} of {total}", { … }) → vrednosti se ubacuju u {…}, brojevi po jeziku
//   t.n(count, "{n} parts")                    → oblik po broju: "1 deo", "3 dela", "7 delova"
//   t.raw(text)                                → tekst koji nije poznat unapred (npr. poruka iz biblioteke)
// Ako prevod fali, prikazuje se engleski original, pa stranica nikad ne ostaje bez teksta.
import type { Catalog } from "./catalog";
import { INTL_LOCALES, type Locale } from "./config";
import type { CatalogEntry, Messages, Plural, PluralEntry, Vars } from "./types";

type PluralKey = { [K in keyof Catalog]: Catalog[K] extends PluralEntry ? K : never }[keyof Catalog];
type PlainKey = Exclude<keyof Catalog, PluralKey>;
export type MessageKey = PlainKey;
export type { PluralKey };

export type Translator = {
  (key: PlainKey, vars?: Vars): string;
  /** Tekst po broju (množina); {n} je sam broj. */
  n(count: number, key: PluralKey, vars?: Vars): string;
  /** Prevod teksta koji nije poznat u vreme pisanja koda; nepoznat tekst ostaje kakav jeste. */
  raw(text: string | null | undefined, vars?: Vars): string;
  /** Datum po jeziku (podrazumevano: "15. dec 2026."). */
  date(value: Date | string | number, options?: Intl.DateTimeFormatOptions): string;
  /** Broj po jeziku ("1.234" na srpskom, "1,234" na engleskom). */
  number(value: number): string;
  locale: Locale;
};

/** Prevodi iz kataloga za jedan jezik. Za engleski su potrebni samo oblici množine. */
export function messagesFor(catalog: Record<string, CatalogEntry>, locale: Locale): Messages {
  const messages: Messages = {};
  for (const [key, entry] of Object.entries(catalog)) {
    if (Array.isArray(entry)) {
      if (locale === "sr" && entry[0]) messages[key] = entry[0];
      if (locale === "sl" && entry[1]) messages[key] = entry[1];
    } else {
      messages[key] = (entry as PluralEntry)[locale];
    }
  }
  return messages;
}

export function createTranslator(locale: Locale, messages: Messages): Translator {
  const intl = INTL_LOCALES[locale];
  const numberFormat = new Intl.NumberFormat(intl);
  const pluralRules = new Intl.PluralRules(intl);

  const fill = (text: string, vars?: Vars) =>
    vars
      ? text.replace(/\{(\w+)\}/g, (match, name: string) => {
          const value = vars[name];
          if (value === undefined || value === null) return match;
          return typeof value === "number" ? numberFormat.format(value) : value;
        })
      : text;

  const lookup = (key: string, vars?: Vars) => {
    const found = messages[key];
    return fill(typeof found === "string" ? found : key, vars);
  };

  // Tekst sa servera već ima ubačene vrednosti ("Use at most 120 characters."), pa se za njega
  // traži ključ sa {…} koji mu odgovara ("Use at most {max} characters.") i vrednosti se prenose.
  let patterns: { regex: RegExp; names: string[]; text: string; fixed: number }[] | undefined;
  const fromPattern = (text: string) => {
    patterns ??= Object.entries(messages).flatMap(([key, value]) => {
      if (typeof value !== "string" || !key.includes("{")) return [];
      const names: string[] = [];
      const source = key
        .split(/\{(\w+)\}/)
        .map((part, i) => (i % 2 ? (names.push(part), "(.+?)") : part.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&")))
        .join("");
      return [{ regex: new RegExp(`^${source}$`, "s"), names, text: value, fixed: key.replace(/\{\w+\}/g, "").length }];
    });
    // Najpre ključevi sa više stalnog teksta, da "{a} {b} added." ne uhvati "Drawing X added.".
    patterns.sort((a, b) => b.fixed - a.fixed);
    for (const { regex, names, text: translated } of patterns) {
      const match = regex.exec(text);
      // I same vrednosti se prevode ako su poznat tekst (npr. naziv polja u "{label} is required.").
      if (match) return fill(translated, Object.fromEntries(names.map((name, i) => [name, lookup(match[i + 1])])));
    }
    return undefined;
  };

  const t = ((key: string, vars?: Vars) => lookup(key, vars)) as Translator;
  t.raw = (text, vars) => {
    if (!text) return "";
    return typeof messages[text] === "string" || vars ? lookup(text, vars) : (fromPattern(text) ?? text);
  };
  t.n = (count, key, vars) => {
    const forms = messages[key] as Plural | undefined;
    const rule = pluralRules.select(count) as keyof Plural;
    const text = forms ? (forms[rule] ?? forms.other) : key;
    return fill(text, { ...vars, n: count });
  };
  t.date = (value, options = { dateStyle: "medium" }) =>
    new Intl.DateTimeFormat(intl, options).format(new Date(value));
  t.number = (value) => numberFormat.format(value);
  t.locale = locale;
  return t;
}
