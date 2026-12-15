// Kompatibilnost rezervnih delova sa uređajima. Deo odgovara uređaju ako je u njegovoj listi
// delova (ProductPart) ili je ručno označen kao kompatibilan (PartCompatibility).
// Čiste funkcije (bez baze), da bi se lako testirale.

/** Najviše uređaja koje jedan deo može ručno da dobije odjednom (forma i uvoz). */
export const MAX_COMPATIBLE_PRODUCTS = 500;

/** Prisma uslov za SparePart: deo odgovara uređaju (lista delova ili ručna kompatibilnost). */
export function partFitsProductWhere(productModelId: string) {
  return {
    OR: [{ productParts: { some: { productModelId } } }, { compatibleProducts: { some: { productModelId } } }],
  };
}

/**
 * Lista šifara iz jedne ćelije ili polja: razdvojene tačka-zarezom, zarezom ili novim redom.
 * Bez praznih i bez ponavljanja (veličina slova se ne računa), redosled kao u unosu.
 */
export function splitCodeList(value: string, normalize: (code: string) => string = (code) => code): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value.split(/[;,\n\r]+/)) {
    const code = normalize(raw.trim());
    if (!code || seen.has(code.toLowerCase())) continue;
    seen.add(code.toLowerCase());
    out.push(code);
  }
  return out;
}

/** Šta treba dodati i šta ukloniti da bi skup ručnih veza postao `next`. */
export function diffIds(current: Iterable<string>, next: Iterable<string>): { add: string[]; remove: string[] } {
  const now = new Set(current);
  const wanted = new Set(next);
  return { add: [...wanted].filter((id) => !now.has(id)), remove: [...now].filter((id) => !wanted.has(id)) };
}
