// Order of documents on the device page and choice of the main document (button at the top of the page).
// Pure functions, easy to test.
import { formatBytes } from "@/lib/storage/file-type";

type Sortable = { title: string; type: { name: string; sortOrder: number }; languages?: string[] };

/**
 * Documents by type (type order from admin), then by name.
 * With a language: within the same type, documents in that language (the user's) come first.
 */
export function sortDocuments<D extends Sortable>(documents: D[], language?: string | null): D[] {
  const inLanguage = (d: D) => (language && d.languages?.includes(language) ? 1 : 0);
  return [...documents].sort(
    (a, b) =>
      a.type.sortOrder - b.type.sortOrder ||
      a.type.name.localeCompare(b.type.name) ||
      inLanguage(b) - inLanguage(a) ||
      a.title.localeCompare(b.title),
  );
}

/** Document language that matches the user's country (ISO country code → language code from LANGUAGES). */
const COUNTRY_LANGUAGES: Record<string, string> = {
  RS: "sr",
  BA: "bs",
  ME: "me",
  HR: "hr",
  SI: "sl",
  MK: "mk",
  AL: "sq",
  XK: "sq",
  HU: "hu",
  RO: "ro",
  BG: "bg",
  GR: "el",
  DE: "de",
  AT: "de",
  IT: "it",
  FR: "fr",
  ES: "es",
  CZ: "cs",
  SK: "sk",
  PL: "pl",
};

export function countryLanguage(countryCode: string | null | undefined): string | null {
  return (countryCode && COUNTRY_LANGUAGES[countryCode.toUpperCase()]) || null;
}

/**
 * Main document: from the most important type (first in order), in the user's language if there is one,
 * then English, then the first one. No documents: null.
 */
export function pickMainDocument<D extends Sortable & { languages: string[] }>(
  documents: D[],
  language: string | null,
): D | null {
  const sorted = sortDocuments(documents);
  const first = sorted[0];
  if (!first) return null;
  const sameType = sorted.filter((d) => d.type.name === first.type.name);
  return (
    (language && sameType.find((d) => d.languages.includes(language))) ||
    sameType.find((d) => d.languages.includes("en")) ||
    first
  );
}

/** "PDF · 3.2 MB" for the main document button and the version info. */
export function fileMeta(file: { mimeType: string; sizeBytes: number }): string {
  return `${file.mimeType === "application/pdf" ? "PDF" : "DOCX"} · ${formatBytes(file.sizeBytes)}`;
}
