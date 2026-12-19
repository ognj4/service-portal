// Translating site text. The same code works on the server (getT) and in the browser (useT).
//   t("Sign out")                              → "Odjava"
//   t("Showing {from}–{to} of {total}", { … }) → values go into {…}, numbers formatted per language
//   t.n(count, "{n} parts")                    → form by number: "1 deo", "3 dela", "7 delova"
//   t.raw(text)                                → text not known in advance (e.g. a message from a library)
// If a translation is missing, the English original is shown, so a page is never left without text.
import type { Catalog } from "./catalog";
import { INTL_LOCALES, type Locale } from "./config";
import type { CatalogEntry, Messages, Plural, PluralEntry, Vars } from "./types";

type PluralKey = { [K in keyof Catalog]: Catalog[K] extends PluralEntry ? K : never }[keyof Catalog];
type PlainKey = Exclude<keyof Catalog, PluralKey>;
export type MessageKey = PlainKey;
export type { PluralKey };

export type Translator = {
  (key: PlainKey, vars?: Vars): string;
  /** Text by number (plural); {n} is the number itself. */
  n(count: number, key: PluralKey, vars?: Vars): string;
  /** Translation of text not known when the code was written; unknown text stays as it is. */
  raw(text: string | null | undefined, vars?: Vars): string;
  /** Date per language (default: "15. dec 2026."). */
  date(value: Date | string | number, options?: Intl.DateTimeFormatOptions): string;
  /** Number per language ("1.234" in Serbian, "1,234" in English). */
  number(value: number): string;
  locale: Locale;
};

/** Catalog translations for one language. English only needs the plural forms. */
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

  // Text from the server already has the values filled in ("Use at most 120 characters."), so for it
  // we look up the matching key with {…} ("Use at most {max} characters.") and carry the values over.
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
    // Keys with more fixed text go first, so "{a} {b} added." doesn't catch "Drawing X added.".
    patterns.sort((a, b) => b.fixed - a.fixed);
    for (const { regex, names, text: translated } of patterns) {
      const match = regex.exec(text);
      // The values themselves are translated too if they are known text (e.g. the field name in "{label} is required.").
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
