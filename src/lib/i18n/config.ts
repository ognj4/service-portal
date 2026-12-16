// Jezici portala. Srpski (latinica) je glavni: sadržaj u bazi je na srpskom,
// a EN i SI su prevodi (tekstovi sajta u catalog/, sadržaj baze u poljima *En i *Sl).
// Ovaj fajl nema zavisnosti, pa ga koriste i proxy, i server, i browser.
export const LOCALES = ["sr", "en", "sl"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "sr";

/** Kolačić sa izabranim jezikom. Proxy po njemu bira verziju stranice. */
export const LOCALE_COOKIE = "lang";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // godinu dana, u sekundama

/** Oznaka na dugmetu: RS / EN / SI (po zemlji, kako su korisnici navikli). */
export const LOCALE_LABELS: Record<Locale, string> = { sr: "RS", en: "EN", sl: "SI" };

/** Naziv jezika na samom tom jeziku (u meniju za izbor jezika). */
export const LOCALE_NAMES: Record<Locale, string> = { sr: "Srpski", en: "English", sl: "Slovenščina" };

/** Oznaka za Intl (datumi, brojevi) i za <html lang>. */
export const INTL_LOCALES: Record<Locale, string> = { sr: "sr-Latn-RS", en: "en-GB", sl: "sl-SI" };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

// Zemlje čiji korisnici podrazumevano dobijaju srpski (razumeju ga bez prevoda).
const SERBIAN_COUNTRIES = new Set(["RS", "BA", "ME", "HR", "MK"]);

/** Podrazumevani jezik po zemlji korisnika: SI → slovenački, region → srpski, ostali → engleski. */
export function localeForCountry(countryCode: string | null | undefined): Locale {
  const code = countryCode?.toUpperCase();
  if (code === "SI") return "sl";
  if (code && SERBIAN_COUNTRIES.has(code)) return "sr";
  return "en";
}

// Jezici iz browsera (Accept-Language) koji se mapiraju na naše.
const BROWSER_LANGUAGES: Record<string, Locale> = {
  sr: "sr",
  hr: "sr",
  bs: "sr",
  sh: "sr",
  cnr: "sr",
  me: "sr",
  sl: "sl",
  en: "en",
};

/**
 * Jezik iz zaglavlja Accept-Language ("sl-SI,sl;q=0.9,en;q=0.8"): prvi koji imamo, po težini.
 * Bez zaglavlja → srpski; browser na nekom drugom jeziku (npr. nemački) → engleski.
 */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header?.trim()) return DEFAULT_LOCALE;
  const tags = header
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { base: tag.trim().toLowerCase().split("-")[0], q: q ? Number(q.slice(2)) || 0 : 1, index };
    })
    .filter((t) => t.base && t.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  for (const { base } of tags) {
    const locale = BROWSER_LANGUAGES[base];
    if (locale) return locale;
  }
  return "en";
}

/** Jezik zahteva: kolačić (izbor korisnika) ima prednost, pa jezik browsera. */
export function resolveLocale(cookieValue: string | null | undefined, acceptLanguage: string | null | undefined): Locale {
  return isLocale(cookieValue) ? cookieValue : localeFromAcceptLanguage(acceptLanguage);
}

/** Adresa bez jezika: "/sr/products/x" → "/products/x" (na serveru usePathname vidi i jezik). */
export function stripLocalePrefix(pathname: string): string {
  const prefix = pathname.split("/")[1];
  return isLocale(prefix) ? pathname.slice(prefix.length + 1) || "/" : pathname;
}

/** Naziv zemlje na jeziku sajta (Intl); ako ga nema, naziv iz baze. */
export function countryName(code: string, fallback: string, locale: Locale): string {
  try {
    return new Intl.DisplayNames([INTL_LOCALES[locale]], { type: "region", fallback: "none" }).of(code.toUpperCase()) ?? fallback;
  } catch {
    return fallback;
  }
}
