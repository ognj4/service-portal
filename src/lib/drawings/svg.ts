// Čišćenje SVG crteža pri uploadu. SVG je tekst koji može da sadrži skripte i linkove,
// a mi ga ubacujemo direktno u stranicu, pa iz njega uklanjamo sve osim samog crteža.
//
// SVG čitamo redom, tag po tag (htmlparser2), i odmah pišemo očišćen tekst, bez pravljenja
// celog DOM-a u memoriji. Ranije je to radio jsdom, koji za crtež od nekoliko MB troši
// stotine MB memorije, pa je server na Renderu (512 MB) pucao pri uploadu.
// Pravilo je lista dozvoljenog: samo poznati SVG elementi i atributi ostaju, sve ostalo ispada.
import { Parser } from "htmlparser2";
import { positionFromAttributes, positionFromText } from "./positions";

export const MAX_SVG_BYTES = 20 * 1024 * 1024; // 20 MB

const SVG_NS = "http://www.w3.org/2000/svg";

/** Elementi koji ostaju (mala slova). Bez <a>, <use>, <foreignObject>, animacija i feImage. */
const ALLOWED_TAGS = new Set([
  "svg", "circle", "clippath", "defs", "desc", "ellipse", "filter", "g", "image", "line",
  "lineargradient", "marker", "mask", "path", "pattern", "polygon", "polyline", "radialgradient",
  "rect", "stop", "style", "switch", "symbol", "text", "title", "tspan", "view",
  "feblend", "fecolormatrix", "fecomponenttransfer", "fecomposite", "feconvolvematrix",
  "fediffuselighting", "fedisplacementmap", "fedistantlight", "fedropshadow", "feflood",
  "fefunca", "fefuncb", "fefuncg", "fefuncr", "fegaussianblur", "femerge", "femergenode",
  "femorphology", "feoffset", "fepointlight", "fespecularlighting", "fespotlight", "fetile",
  "feturbulence",
]);

/** Elementi koji ispadaju zajedno sa svim što je u njima. Ostali nepoznati ispadaju, a sadržaj ostaje. */
const DROP_WITH_CONTENT = new Set([
  "script", "foreignobject", "metadata", "iframe", "noscript", "template", "use",
  "animate", "animatecolor", "animatemotion", "animatetransform", "set", "mpath", "feimage",
]);

/** Atributi koji ostaju (mala slova), uz data-* i aria-*. Bez href, on* i atributa animacija. */
const ALLOWED_ATTRS = new Set([
  "accent-height", "alignment-baseline", "amplitude", "ascent", "azimuth", "basefrequency",
  "baseline-shift", "bias", "class", "clip", "clippathunits", "clip-path", "clip-rule", "color",
  "color-interpolation", "color-interpolation-filters", "color-profile", "color-rendering", "cx",
  "cy", "d", "dx", "dy", "diffuseconstant", "direction", "display", "divisor", "dominant-baseline",
  "edgemode", "elevation", "exponent", "fill", "fill-opacity", "fill-rule", "filter", "filterunits",
  "flood-color", "flood-opacity", "font-family", "font-size", "font-size-adjust", "font-stretch",
  "font-style", "font-variant", "font-weight", "fx", "fy", "gradientunits", "gradienttransform",
  "height", "id", "image-rendering", "in", "in2", "intercept", "k", "k1", "k2", "k3", "k4",
  "kerning", "lang", "lengthadjust", "letter-spacing", "kernelmatrix", "kernelunitlength",
  "lighting-color", "marker-end", "marker-mid", "marker-start", "markerheight", "markerunits",
  "markerwidth", "maskcontentunits", "maskunits", "mask", "mask-type", "media", "mode", "numoctaves",
  "offset", "operator", "opacity", "order", "orient", "orientation", "overflow", "paint-order",
  "pathlength", "patterncontentunits", "patterntransform", "patternunits", "pointer-events",
  "points", "preservealpha", "preserveaspectratio", "primitiveunits", "r", "rx", "ry", "radius",
  "refx", "refy", "result", "rotate", "scale", "seed", "shape-rendering", "slope",
  "specularconstant", "specularexponent", "spreadmethod", "startoffset", "stddeviation",
  "stitchtiles", "stop-color", "stop-opacity", "stroke-dasharray", "stroke-dashoffset",
  "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-opacity", "stroke",
  "stroke-width", "style", "surfacescale", "systemlanguage", "tablevalues", "targetx", "targety",
  "transform", "transform-origin", "text-anchor", "text-decoration", "text-orientation",
  "text-rendering", "textlength", "type", "values", "vector-effect", "viewbox", "visibility",
  "version", "width", "word-spacing", "writing-mode", "xchannelselector", "ychannelselector", "x",
  "x1", "x2", "y", "y1", "y2", "z", "xml:space",
]);

const DATA_OR_ARIA_ATTR = /^(?:data|aria)-[a-z0-9_.-]+$/i;

function escapeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, "&quot;");
}

/**
 * Spoljne slike i fontovi se ne učitavaju: dozvoljeni su samo url(#...) i data: linkovi.
 * Kose crte (CSS escape, npr. "\75rl(") uklanjamo da se url( ne bi sakrio.
 */
function safeCss(value: string): string {
  return value
    .replace(/\\/g, "")
    .replace(/url\(\s*(['"]?)(?!#|data:)[^)]*\)/gi, "none")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/expression\s*\(/gi, "(");
}

type Open = {
  /** Zadržan, izbačen sa sadržajem (drop) ili izbačen a sadržaj ostaje (unwrap). */
  mode: "keep" | "drop" | "unwrap";
  /** Ime kako piše u fajlu (npr. linearGradient) i malim slovima. */
  rawName: string;
  name: string;
  /** Ovaj element (ili roditelj) već označava poziciju, pa se elementi u njemu ne broje. */
  inPosition: boolean;
  /** Za <text> za koji još ne znamo da li je pozicija: njegov tekst i pozicije nađene u njemu. */
  pendingText?: { text: string; inner: string[] };
  /** Tekst <style> elementa: čistimo ga ceo odjednom, kad se element zatvori. */
  css?: string;
};

export type CleanSvg = { svg: string; positions: string[] };

/**
 * Očisti SVG i nađi pozicije na njemu (pravila u lib/drawings/positions.ts), u jednom prolazu.
 * null ako fajl nije SVG.
 */
export function cleanSvg(text: string): CleanSvg | null {
  if (!/<svg[\s>]/i.test(text)) return null;

  const out: string[] = [];
  const positions = new Set<string>();
  const stack: Open[] = [];
  let rootDone = false; // čuvamo samo prvi <svg> u fajlu
  let dropDepth = 0; // > 0: unutar elementa koji ispada sa sadržajem

  const nearestPendingText = () => {
    for (let i = stack.length - 1; i >= 0; i--) {
      const pending = stack[i].pendingText;
      if (pending) return pending;
    }
    return undefined;
  };
  const addPosition = (key: string) => {
    const pending = nearestPendingText();
    if (pending) pending.inner.push(key);
    else positions.add(key);
  };
  const closeOpen = (open: Open) => {
    if (open.mode === "drop") {
      dropDepth--;
      return;
    }
    if (open.mode !== "keep") return;
    if (open.css !== undefined) out.push(escapeText(safeCss(open.css)));
    out.push(`</${open.rawName}>`);
    if (open.pendingText) {
      // <text> koji je sam broj je pozicija; inače važe pozicije nađene u njemu.
      const key = positionFromText(open.pendingText.text);
      if (key) addPosition(key);
      else open.pendingText.inner.forEach(addPosition);
    }
  };

  const parser = new Parser(
    {
      onopentag(rawName, attribs) {
        if (rootDone) return;
        const name = rawName.toLowerCase();
        if (stack.length === 0 && name !== "svg") return; // sve pre korena se preskače
        if (dropDepth > 0 || DROP_WITH_CONTENT.has(name) || name.includes(":")) {
          dropDepth++;
          stack.push({ mode: "drop", rawName, name, inPosition: true });
          return;
        }
        const parentInPosition = stack.at(-1)?.inPosition ?? false;
        if (!ALLOWED_TAGS.has(name)) {
          stack.push({ mode: "unwrap", rawName, name, inPosition: parentInPosition });
          return;
        }

        let tag = `<${rawName}`;
        if (stack.length === 0) tag += ` xmlns="${SVG_NS}"`;
        for (const [attrName, value] of Object.entries(attribs)) {
          const lower = attrName.toLowerCase();
          if (!ALLOWED_ATTRS.has(lower) && !DATA_OR_ARIA_ATTR.test(attrName)) continue;
          const clean = lower === "style" || /url\(/i.test(value) ? safeCss(value) : value;
          tag += ` ${attrName}="${escapeAttr(clean)}"`;
        }
        out.push(`${tag}>`);

        let inPosition = parentInPosition;
        let pendingText: Open["pendingText"];
        if (!inPosition) {
          const key = positionFromAttributes(attribs["data-position"], attribs.id);
          if (key) {
            addPosition(key);
            inPosition = true;
          } else if (name === "text") {
            pendingText = { text: "", inner: [] };
          }
        }
        stack.push({ mode: "keep", rawName, name, inPosition, pendingText, css: name === "style" ? "" : undefined });
      },
      ontext(value) {
        if (rootDone || stack.length === 0 || dropDepth > 0) return;
        const style = stack.findLast((open) => open.css !== undefined);
        if (style) {
          style.css += value;
          return;
        }
        out.push(escapeText(value));
        const pending = nearestPendingText();
        if (pending) pending.text += value;
      },
      onclosetag() {
        if (rootDone || stack.length === 0) return;
        closeOpen(stack.pop()!);
        if (stack.length === 0) rootDone = true;
      },
    },
    { xmlMode: true, decodeEntities: true, recognizeCDATA: true },
  );
  parser.end(text);

  // Fajl koji se prekida pre kraja: zatvaramo ono što je ostalo otvoreno.
  while (stack.length > 0) closeOpen(stack.pop()!);
  if (out.length === 0) return null;
  return { svg: out.join(""), positions: [...positions] };
}

/** Očišćen SVG (samo crtež, bez skripti i spoljnih linkova) ili null ako fajl nije SVG. */
export function sanitizeSvg(text: string): string | null {
  return cleanSvg(text)?.svg ?? null;
}

/** Pozicije koje postoje na (očišćenom) SVG crtežu. */
export function svgPositions(svg: string): string[] {
  return cleanSvg(svg)?.positions ?? [];
}
