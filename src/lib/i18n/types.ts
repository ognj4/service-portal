// Translation shapes in the catalog (catalog/*.ts).
// The key is the English text; the value is [Serbian, Slovenian].
// Text that depends on a number has forms for each language (plural rules differ:
// Serbian one/few/other, Slovenian one/two/few/other, English one/other).
export type Plural = { one?: string; two?: string; few?: string; other: string };
export type PlainEntry = readonly [sr: string, sl: string];
export type PluralEntry = { readonly en: Plural; readonly sr: Plural; readonly sl: Plural };
export type CatalogEntry = PlainEntry | PluralEntry;

/** Translations for one language, ready to send to the browser (data only, no functions). */
export type Messages = Record<string, string | Plural>;

export type Vars = Record<string, string | number | null | undefined>;
