// Oblici prevoda u katalogu (catalog/*.ts).
// Ključ je engleski tekst; vrednost je [srpski, slovenački].
// Tekst koji zavisi od broja ima oblike za svaki jezik (pravila množine su različita:
// srpski one/few/other, slovenački one/two/few/other, engleski one/other).
export type Plural = { one?: string; two?: string; few?: string; other: string };
export type PlainEntry = readonly [sr: string, sl: string];
export type PluralEntry = { readonly en: Plural; readonly sr: Plural; readonly sl: Plural };
export type CatalogEntry = PlainEntry | PluralEntry;

/** Prevodi za jedan jezik, spremni za slanje u browser (samo podaci, bez funkcija). */
export type Messages = Record<string, string | Plural>;

export type Vars = Record<string, string | number | null | undefined>;
