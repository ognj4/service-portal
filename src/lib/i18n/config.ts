// Portal languages. Serbian (Latin) is the main one: database content is in Serbian,
// and EN and SI are translations (site text in catalog/, database content in the *En and *Sl fields).
// This file has no dependencies, so the proxy, the server and the browser all use it.
export const LOCALES = ["sr", "en", "sl"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "sr";

/** Cookie with the chosen language. The proxy uses it to pick the page version. */
export const LOCALE_COOKIE = "lang";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // one year, in seconds

/** Label on the button: RS / EN / SI (by country, as users are used to). */
export const LOCALE_LABELS: Record<Locale, string> = { sr: "RS", en: "EN", sl: "SI" };

/** Language name in that language itself (in the language menu). */
export const LOCALE_NAMES: Record<Locale, string> = { sr: "Srpski", en: "English", sl: "Slovenščina" };

/** Tag for Intl (dates, numbers) and for <html lang>. */
export const INTL_LOCALES: Record<Locale, string> = { sr: "sr-Latn-RS", en: "en-GB", sl: "sl-SI" };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

// Countries whose users get Serbian by default (they understand it without translation).
const SERBIAN_COUNTRIES = new Set(["RS", "BA", "ME", "HR", "MK"]);

/** Default language by the user's country: SI → Slovenian, region → Serbian, others → English. */
export function localeForCountry(countryCode: string | null | undefined): Locale {
  const code = countryCode?.toUpperCase();
  if (code === "SI") return "sl";
  if (code && SERBIAN_COUNTRIES.has(code)) return "sr";
  return "en";
}

// Country whose webshop comes first for each site language, when the viewer has no country
// of their own (visitors, and accounts made after registration stopped asking for a country).
const LOCALE_COUNTRIES: Record<Locale, string | null> = { sr: "RS", sl: "SI", en: null };

/** Market for webshop links: the user's country if known, else the one that matches the site language. */
export function marketCountry(userCountryCode: string | null | undefined, locale: Locale): string | null {
  return userCountryCode ?? LOCALE_COUNTRIES[locale];
}

// Browser languages (Accept-Language) that map to ours.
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
 * Language from the Accept-Language header ("sl-SI,sl;q=0.9,en;q=0.8"): the first one we have, by weight.
 * No header → Serbian; a browser in another language (e.g. German) → English.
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

/** Request language: the cookie (user's choice) wins, then the browser language. */
export function resolveLocale(cookieValue: string | null | undefined, acceptLanguage: string | null | undefined): Locale {
  return isLocale(cookieValue) ? cookieValue : localeFromAcceptLanguage(acceptLanguage);
}

/** Path without the language: "/sr/products/x" → "/products/x" (on the server usePathname includes the language). */
export function stripLocalePrefix(pathname: string): string {
  const prefix = pathname.split("/")[1];
  return isLocale(prefix) ? pathname.slice(prefix.length + 1) || "/" : pathname;
}

/** Country name in the site language (Intl); if there is none, the name from the database. */
export function countryName(code: string, fallback: string, locale: Locale): string {
  try {
    return new Intl.DisplayNames([INTL_LOCALES[locale]], { type: "region", fallback: "none" }).of(code.toUpperCase()) ?? fallback;
  } catch {
    return fallback;
  }
}
