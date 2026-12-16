// Redosled dokumenata na stranici uređaja i izbor glavnog dokumenta (dugme na vrhu stranice).
// Čiste funkcije, lako se testiraju.
import { formatBytes } from "@/lib/storage/file-type";

type Sortable = { title: string; type: { name: string; sortOrder: number }; languages?: string[] };

/**
 * Dokumenti po vrsti (redosled vrsta iz admina), pa po nazivu.
 * Sa jezikom: unutar iste vrste prvo dokumenti na tom jeziku (jezik korisnika).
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

/** Jezik dokumenta koji odgovara zemlji korisnika (ISO kod zemlje → kod jezika iz LANGUAGES). */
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
 * Glavni dokument: iz najvažnije vrste (prva po redosledu), na jeziku korisnika ako postoji,
 * pa na engleskom, pa prvi. Bez dokumenata: null.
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

/** "PDF · 3.2 MB" za dugme glavnog dokumenta i opis verzije. */
export function fileMeta(file: { mimeType: string; sizeBytes: number }): string {
  return `${file.mimeType === "application/pdf" ? "PDF" : "DOCX"} · ${formatBytes(file.sizeBytes)}`;
}
