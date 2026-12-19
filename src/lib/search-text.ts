// Text typed into search boxes, made safe for database queries.
// Prisma sends `contains`, `startsWith` and case-insensitive `equals` to PostgreSQL as LIKE/ILIKE
// without escaping, so % and _ in the user's text were wildcards: "%%" or "__" matched everything,
// "A_1" also found "AB1". And a NUL character (%00 in the URL) made PostgreSQL throw an error.
// Pure functions (no database), so they are easy to test.

/** Longest search text we accept; the rest is cut off. */
export const SEARCH_MAX_LENGTH = 100;

/**
 * Search text from the URL or a form: the first value if there are several, control characters
 * (NUL, tabs, line breaks...) turned into spaces, trimmed, at most `max` characters.
 */
export function cleanSearchText(value: unknown, max = SEARCH_MAX_LENGTH): string {
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first !== "string") return "";
  return first.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max).trim();
}

/** Escapes LIKE wildcards (\ % _), so the text matches literally. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, "\\$&");
}

/** Prisma filter: the field contains this text (any case, % and _ are plain characters). */
export function textContains(text: string) {
  return { contains: escapeLike(text), mode: "insensitive" } as const;
}

/** Prisma filter: the field starts with this text (any case, % and _ are plain characters). */
export function textStartsWith(text: string) {
  return { startsWith: escapeLike(text), mode: "insensitive" } as const;
}

/**
 * Prisma filter: the field equals this text, ignoring case. Uses `in` because Prisma turns
 * `equals` + insensitive into ILIKE (where % and _ are wildcards); `in` becomes LOWER(x) IN (LOWER(...)).
 */
export function textEquals(text: string) {
  return { in: [text], mode: "insensitive" as const };
}
