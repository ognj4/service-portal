// Bulk document upload: suggested data from the file name or an Excel sheet, and checks
// before saving. Pure functions (no database). A suggestion is only a suggestion: the admin sees and edits it before upload,
// and documents are created as drafts, so the admin publishes them only after reviewing.
import { normalizeHeader } from "@/lib/import/columns";
import { isLanguageCode, LANGUAGES } from "./documents";

/** One table row: one file and the data for the document made from it. */
export type BulkRow = {
  fileName: string;
  sha256: string;
  title: string;
  typeId: string;
  languages: string; // "en, sr"
  products: string; // "VTB-850, VTB-900 @ 2022+"
  versionLabel: string;
  issueDate: string; // YYYY-MM-DD or empty
  market: string;
  description: string;
};

export type RowCheck = { errors: string[]; warnings: string[]; targets: string[] };

export type ProductRef = { articleNumber: string; revisionLabel: string | null };

export type CatalogProduct = { id: string; articleNumber: string; modelDesignation: string; name: string; revisions: { id: string; label: string }[] };

// ---------------------------------------------------------------------------
// Suggestion from the file name
// ---------------------------------------------------------------------------

/** "VTB_850-Manual EN.pdf" → " VTB 850 MANUAL EN " (words separated by single spaces). */
function words(text: string): string {
  return ` ${text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()} `;
}

const withoutExtension = (name: string) => name.replace(/\.[^.]+$/, "");

/** Title from the file name: no extension, "_" and "-" become spaces. */
export function titleFromFileName(name: string): string {
  return withoutExtension(name).replace(/[_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 200) || name;
}

/** Version label from the name ("manual_v1.2.pdf" → "1.2"), otherwise "1.0". */
export function versionFromFileName(name: string): string {
  const match = withoutExtension(name).match(/(?:^|[^a-z])(?:v|ver|rev)[ ._-]?(\d+(?:\.\d+)*)(?![\d])/i);
  return match ? match[1] : "1.0";
}

/** Languages from the name: two-letter words that are language codes ("_EN_SR" → en, sr). */
export function languagesFromFileName(name: string, skip: string[] = []): string[] {
  // Words from model names ("CS 1") are not languages, so we remove them first.
  let text = words(withoutExtension(name));
  for (const phrase of skip) text = text.replace(` ${words(phrase).trim()} `, " ");
  const found = text
    .trim()
    .split(" ")
    .map((w) => w.toLowerCase())
    .filter((w) => w.length === 2 && isLanguageCode(w));
  return [...new Set(found)];
}

/** Devices whose item code or model name appears in the file name (as whole words). */
export function productsFromFileName(name: string, products: CatalogProduct[]): CatalogProduct[] {
  const text = words(withoutExtension(name));
  return products.filter((p) =>
    [p.articleNumber, p.modelDesignation].some((value) => {
      const phrase = words(value).trim();
      const joined = phrase.replace(/ /g, "");
      if (joined.length < 3) return false; // too short: too many false matches
      // "VTB 850" can also be written as "VTB850" in the file name.
      return text.includes(` ${phrase} `) || text.includes(` ${joined} `);
    }),
  );
}

/** Words that hint at the document type, Serbian ones too. The key is a word from the type name. */
const TYPE_SYNONYMS: Record<string, string[]> = {
  OWNER: ["OWNER", "USER", "UPOTREBU", "KORISNICKO", "INSTRUCTION", "INSTRUCTIONS", "OPERATING", "UPORABO", "NAVODILA"],
  SERVICE: ["SERVICE", "SERVIS", "SERVISNO", "SERVISNI", "REPAIR", "WORKSHOP"],
  PARTS: ["PARTS", "SPARE", "DELOVI", "DIJELOVI", "REZERVNI", "PARTLIST", "PARTSLIST"],
  EXPLODED: ["EXPLODED", "CRTEZ", "DRAWING"],
  WIRING: ["WIRING", "SCHEMA", "SHEMA", "ELECTRICAL"],
  DECLARATION: ["DECLARATION", "CE", "DOC", "IZJAVA", "CONFORMITY"],
  WARRANTY: ["WARRANTY", "GARANCIJA", "GARANTNI"],
  BROCHURE: ["BROCHURE", "LEAFLET", "KATALOG", "CATALOGUE", "CATALOG"],
};

/** Document type from the words in the file name; null if nothing matches. */
export function typeFromFileName(name: string, types: { id: string; name: string }[]): string | null {
  const text = words(withoutExtension(name));
  let best: { id: string; score: number } | null = null;
  for (const type of types) {
    const typeWords = words(type.name).trim().split(" ").filter((w) => w.length >= 3 && w !== "LIST" && w !== "MANUAL");
    let score = 0;
    for (const word of typeWords) {
      const synonyms = TYPE_SYNONYMS[word] ?? [word];
      if (synonyms.some((s) => text.includes(` ${s} `))) score += 2;
    }
    // "manual" or "uputstvo" with no other words: most likely a user manual.
    if (score === 0 && (text.includes(" MANUAL ") || text.includes(" UPUTSTVO ")) && /owner|user/i.test(type.name)) score = 1;
    if (score > 0 && (!best || score > best.score)) best = { id: type.id, score };
  }
  return best?.id ?? null;
}

/** The full suggestion for one file. */
export function suggestRow(
  file: { name: string; sha256: string },
  products: CatalogProduct[],
  types: { id: string; name: string }[],
): BulkRow {
  const matched = productsFromFileName(file.name, products);
  return {
    fileName: file.name,
    sha256: file.sha256,
    title: titleFromFileName(file.name),
    typeId: typeFromFileName(file.name, types) ?? "",
    languages: languagesFromFileName(
      file.name,
      matched.flatMap((p) => [p.articleNumber, p.modelDesignation]),
    ).join(", "),
    products: matched.map((p) => p.articleNumber).join(", "),
    versionLabel: versionFromFileName(file.name),
    issueDate: "",
    market: "",
    description: "",
  };
}

// ---------------------------------------------------------------------------
// Table (Excel/CSV) with data for the files
// ---------------------------------------------------------------------------

type MappingKey = "fileName" | "title" | "type" | "languages" | "products" | "versionLabel" | "issueDate" | "market" | "description";

const MAPPING_COLUMNS: Record<MappingKey, string[]> = {
  fileName: ["file name", "file", "filename", "naziv fajla", "fajl"],
  title: ["title", "naslov", "naziv"],
  type: ["type", "document type", "vrsta", "vrsta dokumenta"],
  languages: ["languages", "language", "jezici", "jezik"],
  products: ["products", "product", "article numbers", "article number", "uredjaji", "sifra artikla"],
  versionLabel: ["version", "verzija"],
  issueDate: ["issue date", "date", "datum"],
  market: ["market", "trziste"],
  description: ["description", "opis"],
};

export type MappingRow = Partial<Record<MappingKey, string>> & { row: number };

/** Table rows by file name (case-insensitive). The first non-empty row is the header. */
export function parseMapping(rows: { row: number; cells: string[] }[]): { byFile: Map<string, MappingRow>; issues: string[] } {
  const issues: string[] = [];
  const byFile = new Map<string, MappingRow>();
  const filled = rows.filter((r) => r.cells.some((c) => c.trim()));
  if (filled.length === 0) return { byFile, issues: ["The table is empty."] };
  const [header, ...data] = filled;
  const keys = header.cells.map((cell) => {
    const normalized = normalizeHeader(cell);
    return Object.entries(MAPPING_COLUMNS).find(([key, aliases]) => [key, ...aliases].some((a) => normalizeHeader(a) === normalized))?.[0] ?? null;
  });
  if (!keys.includes("fileName")) return { byFile, issues: ['The table needs a "File name" column.'] };
  for (const r of data) {
    const entry: MappingRow = { row: r.row };
    keys.forEach((key, i) => {
      if (key && r.cells[i]?.trim()) entry[key as MappingKey] = r.cells[i].trim();
    });
    if (!entry.fileName) continue;
    const name = entry.fileName.toLowerCase();
    if (byFile.has(name)) issues.push(`Row ${r.row}: ${entry.fileName} is already in the table.`);
    else byFile.set(name, entry);
  }
  return { byFile, issues };
}

/** Suggestion filled in with data from the table (the table wins). */
export function applyMapping(row: BulkRow, entry: MappingRow | undefined, types: { id: string; name: string }[]): { row: BulkRow; issue?: string } {
  if (!entry) return { row };
  const next = { ...row };
  let issue: string | undefined;
  if (entry.title) next.title = entry.title;
  if (entry.type) {
    const type = types.find((t) => t.name.toLowerCase() === entry.type!.toLowerCase());
    if (type) next.typeId = type.id;
    else issue = `${row.fileName}: document type "${entry.type}" not found.`;
  }
  if (entry.languages) next.languages = entry.languages;
  if (entry.products) next.products = entry.products;
  if (entry.versionLabel) next.versionLabel = entry.versionLabel;
  if (entry.issueDate) next.issueDate = entry.issueDate;
  if (entry.market) next.market = entry.market;
  if (entry.description) next.description = entry.description;
  return { row: next, issue };
}

// ---------------------------------------------------------------------------
// Row check
// ---------------------------------------------------------------------------

/** "VTB-850, VTB-900 @ 2022+" → two devices, the second only for revision 2022+. Separator: , ; or new line. */
export function parseProductRefs(text: string): ProductRef[] {
  return text
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [articleNumber, revision] = part.split("@").map((s) => s.trim());
      return { articleNumber, revisionLabel: revision || null };
    });
}

/** Language codes from text: "en, SR" → ["en", "sr"]; names ("English") work too. */
export function parseLanguages(text: string): { codes: string[]; unknown: string[] } {
  const codes: string[] = [];
  const unknown: string[] = [];
  for (const part of text.split(/[,;\s]+/).filter(Boolean)) {
    const lower = part.toLowerCase();
    const code = isLanguageCode(lower) ? lower : Object.entries(LANGUAGES).find(([, name]) => name.toLowerCase() === lower)?.[0];
    if (code) {
      if (!codes.includes(code)) codes.push(code);
    } else unknown.push(part);
  }
  return { codes, unknown };
}

export type CheckContext = {
  typeIds: Set<string>;
  productsByArticle: Map<string, CatalogProduct>;
  /** sha256 → title of the document that already has this file. */
  existingFiles: Map<string, string>;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Errors (the row can't be uploaded) and warnings; targets are the devices to show. */
export function checkRow(row: BulkRow, ctx: CheckContext): RowCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const targets: string[] = [];

  if (!row.title.trim()) errors.push("Title is required.");
  else if (row.title.trim().length > 200) errors.push("Title is too long.");
  if (!row.typeId) errors.push("Select a document type.");
  else if (!ctx.typeIds.has(row.typeId)) errors.push("Document type not found.");
  if (!row.versionLabel.trim()) errors.push("Version is required, e.g. 1.0.");
  else if (row.versionLabel.trim().length > 50) errors.push("Version is too long.");
  if (row.issueDate && (!DATE.test(row.issueDate) || Number.isNaN(Date.parse(row.issueDate)))) errors.push("Issue date must be YYYY-MM-DD.");
  if (row.market.length > 100) errors.push("Market is too long.");
  if (row.description.length > 2000) errors.push("Description is too long.");

  const languages = parseLanguages(row.languages);
  if (languages.unknown.length) errors.push(`Unknown language: ${languages.unknown.join(", ")}.`);
  if (languages.codes.length === 0 && languages.unknown.length === 0) warnings.push("No language selected.");

  const refs = parseProductRefs(row.products);
  if (refs.length === 0) warnings.push("Not linked to any product.");
  for (const ref of refs) {
    const product = ctx.productsByArticle.get(ref.articleNumber);
    if (!product) {
      errors.push(`Product ${ref.articleNumber} not found.`);
      continue;
    }
    if (ref.revisionLabel && !product.revisions.some((r) => r.label.toLowerCase() === ref.revisionLabel!.toLowerCase())) {
      errors.push(`${product.name} has no revision "${ref.revisionLabel}".`);
      continue;
    }
    targets.push(`${product.name} (${product.articleNumber})${ref.revisionLabel ? `, rev. ${ref.revisionLabel}` : ""}`);
  }

  const existing = ctx.existingFiles.get(row.sha256);
  if (existing) warnings.push(`The same file is already in the portal: "${existing}".`);
  return { errors, warnings, targets };
}

/** The same file twice in one upload. */
export function duplicateFiles(rows: { fileName: string; sha256: string }[]): Map<string, string> {
  const first = new Map<string, string>();
  const duplicates = new Map<string, string>();
  for (const row of rows) {
    const seen = first.get(row.sha256);
    if (seen) duplicates.set(row.fileName, seen);
    else first.set(row.sha256, row.fileName);
  }
  return duplicates;
}
