// Povezivanje brojeva na SVG crtežu sa pozicijama delova (ProductPart.position).
// Broj na crtežu prepoznajemo ovim redom:
//   1. atribut data-position="12"
//   2. id elementa kao "pos-12", "pos_12", "position12" ili "p12"
//   3. tekst <text> koji je samo broj, npr. "12" ili "12a"
// Pravila su u positionFromAttributes i positionFromText: browser ih primenjuje na DOM
// (findPositionElements), a server na SVG dok ga čita pri uploadu (lib/drawings/svg.ts).

const ID_PATTERN = /^(?:position|pos|p)[-_]?([0-9]{1,4}[a-z]?)$/i;
const TEXT_PATTERN = /^[0-9]{1,4}[a-z]?$/i;

/** Pozicije poredimo bez razmaka i bez razlike velikih i malih slova ("12A" = "12a"). */
export function positionKey(value: string): string {
  return value.trim().toLowerCase();
}

/** Pozicija iz atributa data-position ili id elementa, ili null. */
export function positionFromAttributes(dataPosition: string | null | undefined, id: string | null | undefined): string | null {
  if (dataPosition && dataPosition.trim()) return positionKey(dataPosition);
  const match = id?.match(ID_PATTERN);
  if (match) return positionKey(match[1]);
  return null;
}

/** Pozicija iz teksta elementa <text> ("12", "12a"), ili null. */
export function positionFromText(text: string): string | null {
  const trimmed = text.trim();
  return TEXT_PATTERN.test(trimmed) ? positionKey(trimmed) : null;
}

/** Pozicija koju element označava na crtežu, ili null. */
export function elementPosition(el: Element): string | null {
  const fromAttributes = positionFromAttributes(el.getAttribute("data-position"), el.getAttribute("id"));
  if (fromAttributes) return fromAttributes;
  if (el.localName === "text") return positionFromText(el.textContent ?? "");
  return null;
}

/** Svi elementi crteža koji označavaju pozicije. Element unutar već pronađenog se preskače. */
export function findPositionElements(root: ParentNode): Map<string, Element[]> {
  const found = new Map<string, Element[]>();
  const matched = new Set<Element>();
  for (const el of root.querySelectorAll("[data-position], [id], text")) {
    const key = elementPosition(el);
    if (!key) continue;
    let parent = el.parentElement;
    while (parent && !matched.has(parent)) parent = parent.parentElement;
    if (parent) continue;
    matched.add(el);
    found.set(key, [...(found.get(key) ?? []), el]);
  }
  return found;
}

/**
 * Šta ne valja u povezivanju: pozicije iz tabele kojih nema na crtežu (missing)
 * i brojevi sa crteža za koje nema dela u tabeli (unused).
 */
export function mappingReport(drawingPositions: Iterable<string>, rowPositions: (string | null)[]) {
  const onDrawing = new Set([...drawingPositions].map(positionKey));
  const inTable = new Set(rowPositions.filter((p): p is string => !!p && !!p.trim()).map(positionKey));
  const sort = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });
  return {
    missing: [...inTable].filter((p) => !onDrawing.has(p)).sort(sort),
    unused: [...onDrawing].filter((p) => !inTable.has(p)).sort(sort),
  };
}
