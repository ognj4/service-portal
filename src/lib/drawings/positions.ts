// Linking numbers on an SVG drawing to part positions (ProductPart.position).
// We recognize a number on the drawing in this order:
//   1. data-position="12" attribute
//   2. element id like "pos-12", "pos_12", "position12" or "p12"
//   3. a <text> that is only a number, e.g. "12" or "12a"
// The rules are in positionFromAttributes and positionFromText: the browser applies them to the DOM
// (findPositionElements), and the server to the SVG while reading it on upload (lib/drawings/svg.ts).

const ID_PATTERN = /^(?:position|pos|p)[-_]?([0-9]{1,4}[a-z]?)$/i;
const TEXT_PATTERN = /^[0-9]{1,4}[a-z]?$/i;

/** Positions are compared without spaces and ignoring case ("12A" = "12a"). */
export function positionKey(value: string): string {
  return value.trim().toLowerCase();
}

/** Position from the data-position attribute or the element id, or null. */
export function positionFromAttributes(dataPosition: string | null | undefined, id: string | null | undefined): string | null {
  if (dataPosition && dataPosition.trim()) return positionKey(dataPosition);
  const match = id?.match(ID_PATTERN);
  if (match) return positionKey(match[1]);
  return null;
}

/** Position from the text of a <text> element ("12", "12a"), or null. */
export function positionFromText(text: string): string | null {
  const trimmed = text.trim();
  return TEXT_PATTERN.test(trimmed) ? positionKey(trimmed) : null;
}

/** The position an element marks on the drawing, or null. */
export function elementPosition(el: Element): string | null {
  const fromAttributes = positionFromAttributes(el.getAttribute("data-position"), el.getAttribute("id"));
  if (fromAttributes) return fromAttributes;
  if (el.localName === "text") return positionFromText(el.textContent ?? "");
  return null;
}

/** All drawing elements that mark positions. An element inside one already found is skipped. */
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
 * What is wrong with the linking: positions from the table missing on the drawing (missing)
 * and numbers on the drawing with no part in the table (unused).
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
