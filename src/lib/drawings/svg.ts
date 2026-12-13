// Čišćenje SVG crteža pri uploadu. SVG je tekst koji može da sadrži skripte i linkove,
// a mi ga ubacujemo direktno u stranicu, pa iz njega uklanjamo sve osim samog crteža.
import createDOMPurify from "dompurify";
import { JSDOM } from "jsdom";
import { findPositionElements } from "./positions";

export const MAX_SVG_BYTES = 20 * 1024 * 1024; // 20 MB

/** Očišćen SVG (samo crtež, bez skripti i spoljnih linkova) ili null ako fajl nije SVG. */
export function sanitizeSvg(text: string): string | null {
  if (!/<svg[\s>]/i.test(text)) return null;
  const { window } = new JSDOM("");
  const purify = createDOMPurify(window);
  const clean = purify.sanitize(text, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ["foreignObject", "a", "use"],
    FORBID_ATTR: ["href", "xlink:href"],
  });
  const doc = new JSDOM(`<body>${clean}</body>`).window.document;
  const svg = doc.body.querySelector("svg");
  if (!svg) return null;
  // Spoljne slike i fontovi se ne učitavaju: dozvoljeni su samo data: linkovi u stilovima.
  return svg.outerHTML.replace(/url\(\s*(['"]?)(?!#|data:)[^)]*\)/gi, "none");
}

/** Pozicije koje postoje na (očišćenom) SVG crtežu. */
export function svgPositions(svg: string): string[] {
  const doc = new JSDOM(`<body>${svg}</body>`).window.document;
  return [...findPositionElements(doc.body).keys()];
}
