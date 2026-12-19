// Data quality check after the migration: possible duplicates. Pure functions (no database).
// These are only hints: the admin reviews the groups and decides what is really a duplicate.

/** "AB-12 / x" → "AB12X": upper case, letters and digits only. */
export function compactKey(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/** Code without spelling differences and leading zeros: "0012", "00-12" and "12" are the same code. */
export function codeKey(value: string | null | undefined): string {
  return compactKey(value).replace(/^0+(?=.)/, "");
}

/** Groups with the same key (at least two items). An empty key doesn't count. */
export function duplicateGroups<T>(
  items: T[],
  key: (item: T) => string,
): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    if (!k) continue;
    groups.set(k, [...(groups.get(k) ?? []), item]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}
