// Provera kvaliteta podataka posle migracije: mogući duplikati. Čiste funkcije (bez baze).
// Ovo su samo sumnje: admin pregleda grupe i sam odluči šta je zaista duplikat.

/** "AB-12 / x" → "AB12X": velika slova, samo slova i brojevi. */
export function compactKey(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/** Šifra bez razlika u pisanju i bez nula na početku: "0012", "00-12" i "12" su ista šifra. */
export function codeKey(value: string | null | undefined): string {
  return compactKey(value).replace(/^0+(?=.)/, "");
}

/** Grupe sa istim ključem (bar dve stavke). Prazan ključ se ne računa. */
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
