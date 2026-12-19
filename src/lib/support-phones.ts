// Support phone numbers in the header (phone button next to the language).
// The numbers are entered in Admin → Support phones: one per country (Country.supportPhone)
// and an international one (HomeSettings.supportPhone) for everyone else.
// Which number is shown first, in this order:
//   1. the country the visitor picked in the phone menu (cookie, remembered for a year)
//   2. the signed-in user's country
//   3. the country Cloudflare sees the visitor in (CF-IPCountry header)
//   4. the country of the site language (sr → RS, sl → SI)
//   5. the international number
// This file has no server imports, so the browser uses it too.

export type SupportPhone = {
  /** ISO country code (RS, SI...), null for the international number. */
  country: string | null;
  /** Number as shown, with spaces. */
  phone: string;
};

/** Cookie with the country picked in the phone menu; INTL means the international number. */
export const SUPPORT_COUNTRY_COOKIE = "support_country";
export const INTERNATIONAL = "INTL";
export const SUPPORT_COUNTRY_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // one year, in seconds

/** Allowed characters: digits, spaces, + - / ( ) and at least 5 digits. */
export function isValidSupportPhone(value: string): boolean {
  return /^\+?[\d\s\-/()]{5,30}$/.test(value) && (value.match(/\d/g)?.length ?? 0) >= 5;
}

/** Key of a list entry: the country code, or INTL for the international number. */
export const supportPhoneKey = (entry: SupportPhone) => entry.country ?? INTERNATIONAL;

/**
 * The entry to show first (see the order at the top of this file).
 * `phones` is the list from the database; candidates that have no number of their own are skipped.
 */
export function pickSupportPhone(
  phones: SupportPhone[],
  candidates: { chosen?: string | null; userCountry?: string | null; ipCountry?: string | null; localeCountry?: string | null },
): SupportPhone | null {
  const byKey = new Map(phones.map((entry) => [supportPhoneKey(entry), entry]));
  for (const code of [candidates.chosen, candidates.userCountry, candidates.ipCountry, candidates.localeCountry]) {
    const entry = code ? byKey.get(code.toUpperCase()) : undefined;
    if (entry) return entry;
  }
  return byKey.get(INTERNATIONAL) ?? phones[0] ?? null;
}

/** Link for the phone app: "+381 11 000 0000" → "tel:+381110000000". */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
