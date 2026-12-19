// Import plan: from the parsed sheets and the current database state, build the list of changes, errors and warnings.
// Pure function (no database): the same plan is shown as a preview and, after confirmation, executed.
// Rule: if there is any error in the file, nothing is imported.
import { slugify, SLUG_PATTERN } from "@/lib/catalog/slug";
import { findPartCategory, partCategoryPath } from "@/lib/parts/part-categories";
import { detectKind, isIgnoredSheet, KIND_BY_NAME, mapHeaders, normalizeHeader, WEBSHOP_KEY, type ImportKind } from "./columns";

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

export type Sheet = { name: string; rows: { row: number; cells: string[] }[] };

export type ImportRow = { sheet: string; row: number; values: Record<string, string> };

export type ParsedSheet = { name: string; kind: ImportKind; rows: ImportRow[] };

export type Options = { replaceLists: boolean };

/** Database state, only what the rows in the file need. */
export type Snapshot = {
  brands: ({
    id: string;
    name: string;
    slug: string;
    description: string | null;
    sortOrder: number;
    status: RecordStatus;
    categories: ({ id: string; name: string; slug: string; parentId: string | null; description: string | null; sortOrder: number; status: RecordStatus } & Translations<"name" | "description">)[];
  } & Translations<"description">)[];
  products: ({
    id: string;
    articleNumber: string;
    name: string;
    modelDesignation: string;
    brandId: string;
    description: string | null;
    oemDesignation: string | null;
    oemManufacturer: string | null;
    ean: string | null;
    lifecycleStatus: "ACTIVE" | "DISCONTINUED";
    categoryLinks: { categoryId: string; isPrimary: boolean }[];
    revisions: { id: string; label: string }[];
    drawings: { id: string; title: string; titleEn: string | null; titleSl: string | null }[];
    parts: {
      id: string;
      partNumber: string;
      revisionId: string | null;
      drawingId: string | null;
      position: string | null;
      quantity: number;
      notes: string | null;
      sortOrder: number;
    }[];
  } & Translations<"name" | "description">)[];
  parts: ({
    id: string;
    partNumber: string;
    name: string;
    description: string | null;
    oemPartNumber: string | null;
    oemManufacturer: string | null;
    status: "ACTIVE" | "DISCONTINUED" | "ARCHIVED";
    replacedByNumber: string | null;
    supersessionNote: string | null;
    /** Devices the part fits (free text). */
    compatibleWith: string | null;
    /** Part category (a subgroup from the PartCategory tree). */
    partCategoryId?: string | null;
  } & Translations<"name" | "description">)[];
  /** The whole part category tree, for the "Part category" column. */
  partCategories?: { id: string; parentId: string | null; name: string; nameEn: string | null; nameSl: string | null; sortOrder: number; status: RecordStatus }[];
  /** All existing replacement parts in the portal (part number → replacement part number), to check for loops. */
  supersessions: [string, string][];
  /** countryCodes: webshop countries (RS, BA, SI...), for the "Code RS" columns when importing from a device page. */
  webshops: { id: string; name: string; countryCodes?: string[] }[];
  webshopLinks: { partNumber: string; webshopId: string; articleCode: string; url: string | null; externalId: string | null }[];
};

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

export type Issue = { sheet: string; row: number | null; level: "error" | "warning"; message: string };

export type Change = { sheet: string; row: number | null; action: "create" | "update" | "delete"; text: string };

export type SheetSummary = { sheet: string; kind: ImportKind; rows: number; create: number; update: number; unchanged: number; delete: number };

type RecordStatus = "ACTIVE" | "ARCHIVED";

/** Field translations: descriptionEn, descriptionSl... (null = no translation, Serbian is shown). */
type Translations<K extends string> = Record<`${K}${"En" | "Sl"}`, string | null>;

/** Temporary ID for a brand or category that is yet to be created. */
export const NEW_ID_PREFIX = "new:";

type CatalogData = { name: string; slug: string; description: string | null; sortOrder: number; status: RecordStatus } & Partial<Translations<"name" | "description">>;

type ProductData = {
  name: string;
  modelDesignation: string;
  articleNumber: string;
  brandId: string;
  description: string | null;
  oemDesignation: string | null;
  oemManufacturer: string | null;
  ean: string | null;
  lifecycleStatus: "ACTIVE" | "DISCONTINUED";
} & Translations<"name" | "description">;

/** Part fields that can also be changed from the Product parts sheet. */
const PART_FIELD_KEYS = ["oemPartNumber", "oemManufacturer", "nameEn", "nameSl", "compatibleWith"] as const;

/** Max length of "Compatible with" (same as in the part form). */
const COMPATIBLE_MAX = 2000;
type PartFields = { [K in (typeof PART_FIELD_KEYS)[number]]: string | null };

type PartData = {
  partNumber: string;
  name: string;
  description: string | null;
  oemPartNumber: string | null;
  oemManufacturer: string | null;
  compatibleWith: string | null;
  partCategoryId?: string | null;
  status: "ACTIVE" | "DISCONTINUED" | "ARCHIVED";
  supersessionNote: string | null;
} & Translations<"name" | "description">;

/** Operations to run. Devices and parts are keyed by code, because new ones don't have an ID yet. */
export type Operations = {
  createBrands: (CatalogData & { tempId: string })[];
  updateBrands: { id: string; data: Partial<CatalogData> }[];
  /** Order matters: a parent always comes before its subcategory. brandId and parentId can be temporary. */
  createCategories: (CatalogData & { tempId: string; brandId: string; parentId: string | null })[];
  updateCategories: { id: string; data: Partial<CatalogData> }[];
  createParts: PartData[];
  updateParts: { id: string; data: Partial<PartData> }[];
  setReplacements: { partNumber: string; replacedByNumber: string | null }[];
  createProducts: (ProductData & { categoryId: string })[];
  updateProducts: { id: string; data: Partial<ProductData>; primaryCategoryId: string | null }[];
  createRevisions: { articleNumber: string; label: string }[];
  createProductParts: {
    articleNumber: string;
    revisionLabel: string | null;
    partNumber: string;
    position: string | null;
    quantity: number;
    notes: string | null;
    drawingId: string | null;
    sortOrder: number;
  }[];
  updateProductParts: { id: string; quantity: number; notes: string | null; drawingId: string | null; sortOrder: number }[];
  deleteProductParts: string[];
  upsertWebshopLinks: { partNumber: string; webshopId: string; articleCode: string; url: string | null; externalId: string | null; exists: boolean }[];
};

export type Plan = {
  sheets: SheetSummary[];
  issues: Issue[];
  changes: Change[];
  operations: Operations;
};

// ---------------------------------------------------------------------------
// Reading sheets
// ---------------------------------------------------------------------------

/** Recognizes sheets and columns; the first non-empty row is the header. */
export function parseSheets(sheets: Sheet[]): { parsed: ParsedSheet[]; issues: Issue[] } {
  const parsed: ParsedSheet[] = [];
  const issues: Issue[] = [];
  const seenKinds = new Map<ImportKind, string>();

  for (const sheet of sheets) {
    const rows = sheet.rows.filter((r) => r.cells.some((c) => c.trim() !== ""));
    if (isIgnoredSheet(sheet.name) || rows.length === 0) continue;
    const [header, ...data] = rows;
    const headers = header.cells.map((c) => c.trim());
    const kind = detectKind(sheet.name, headers);
    if (!kind) {
      issues.push({ sheet: sheet.name, row: null, level: "warning", message: "Sheet not recognized (name or columns do not match the template). It is skipped." });
      continue;
    }
    if (seenKinds.has(kind)) {
      issues.push({ sheet: sheet.name, row: null, level: "error", message: `Two sheets with ${KIND_BY_NAME[kind].title.toLowerCase()}: "${seenKinds.get(kind)}" and "${sheet.name}". Put them in one sheet.` });
      continue;
    }
    seenKinds.set(kind, sheet.name);

    const keys = mapImportHeaders(kind, headers);
    const def = KIND_BY_NAME[kind];
    const ignored = headers.filter((h, i) => h && !keys[i]);
    if (ignored.length) {
      issues.push({ sheet: sheet.name, row: header.row, level: "warning", message: `Columns not used: ${ignored.join(", ")}.` });
    }
    const missing = def.columns.filter((c) => c.required && !keys.includes(c.key));
    if (missing.length) {
      issues.push({ sheet: sheet.name, row: header.row, level: "error", message: `Missing column: ${missing.map((c) => c.label).join(", ")}.` });
      continue;
    }
    parsed.push({
      name: sheet.name,
      kind,
      rows: data.map((r) => ({
        sheet: sheet.name,
        row: r.row,
        values: Object.fromEntries(keys.flatMap((key, i) => (key ? [[key, (r.cells[i] ?? "").trim()]] : []))),
      })),
    });
  }
  // Execution order: devices and parts before the links between them.
  const order: ImportKind[] = ["brands", "categories", "products", "parts", "productParts", "webshopCodes"];
  parsed.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return { parsed, issues };
}

/**
 * Import from a single device page: only that device's parts list, from one sheet.
 * The item code column isn't needed; if present, it must be empty or this code.
 * Uses the "Product parts" sheet if there is one, otherwise the first sheet with data.
 */
export function parseProductPartsSheet(sheets: Sheet[], articleNumber: string): { parsed: ParsedSheet[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const candidates = sheets
    .map((sheet) => ({ ...sheet, rows: sheet.rows.filter((r) => r.cells.some((c) => c.trim() !== "")) }))
    .filter((sheet) => !isIgnoredSheet(sheet.name) && sheet.rows.length > 0);
  const sheet =
    candidates.find((s) => detectKind(s.name, s.rows[0].cells.map((c) => c.trim())) === "productParts") ?? candidates[0];
  if (!sheet) return { parsed: [], issues: [{ sheet: "", row: null, level: "error", message: "The file has no data." }] };
  for (const other of candidates) {
    if (other !== sheet) issues.push({ sheet: other.name, row: null, level: "warning", message: "Only one sheet is imported here. This sheet is skipped." });
  }

  const [header, ...data] = sheet.rows;
  const headers = header.cells.map((c) => c.trim());
  const keys = mapImportHeaders("productParts", headers);
  const ignored = headers.filter((h, i) => h && !keys[i]);
  if (ignored.length) issues.push({ sheet: sheet.name, row: header.row, level: "warning", message: `Columns not used: ${ignored.join(", ")}.` });
  if (!keys.includes("partNumber")) {
    issues.push({ sheet: sheet.name, row: header.row, level: "error", message: "Missing column: Part number." });
    return { parsed: [], issues };
  }

  const rows: ImportRow[] = [];
  for (const r of data) {
    const values: Record<string, string> = Object.fromEntries(keys.flatMap((key, i) => (key ? [[key, (r.cells[i] ?? "").trim()]] : [])));
    if (values.articleNumber && values.articleNumber !== articleNumber) {
      issues.push({ sheet: sheet.name, row: r.row, level: "error", message: `This row is for product ${values.articleNumber}, not ${articleNumber}. Remove the row or use the import page for other products.` });
      continue;
    }
    rows.push({ sheet: sheet.name, row: r.row, values: { ...values, articleNumber } });
  }
  return { parsed: [{ name: sheet.name, kind: "productParts", rows }], issues };
}

/** Sheets where the "Code RS", "Code <webshop name>"... columns set the part number on a webshop. */
const SHEETS_WITH_WEBSHOP_CODES: ImportKind[] = ["parts", "productParts"];

/**
 * Sheet columns like mapHeaders, plus webshop code columns on the Parts and Product parts sheets:
 * "Code RS", "Šifra BA", "SI code" (webshop country) or "Code <webshop name>".
 */
function mapImportHeaders(kind: ImportKind, headers: string[]): (string | null)[] {
  const keys = mapHeaders(kind, headers);
  if (!SHEETS_WITH_WEBSHOP_CODES.includes(kind)) return keys;
  return keys.map((key, i) => {
    if (key) return key;
    const target = webshopColumnTarget(headers[i]);
    const webshopKey = target ? `${WEBSHOP_KEY}${target}` : null;
    return webshopKey && !keys.includes(webshopKey) ? webshopKey : null;
  });
}

const CODE_WORDS = ["webshopcode", "webshopsifra", "sifrawebshop", "code", "sifra"];

/** "Code RS" / "Šifra BA" / "SI code" → "rs" / "ba" / "si"; null if the column isn't a webshop code. */
export function webshopColumnTarget(header: string): string | null {
  const h = normalizeHeader(header);
  for (const word of CODE_WORDS) {
    const rest = h.startsWith(word) ? h.slice(word.length) : h.endsWith(word) ? h.slice(0, -word.length) : null;
    if (rest) return rest;
  }
  return null;
}

/**
 * Turns the webshop code columns (Parts and Product parts sheets) into a "Webshop codes" sheet,
 * so the same code as for the Webshop codes sheet imports them. A column maps to a webshop by country ("Code RS") or name.
 * An empty cell changes nothing.
 */
export function productWebshopCodes(parsed: ParsedSheet[], webshops: Snapshot["webshops"]): { parsed: ParsedSheet[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const result: ParsedSheet[] = [...parsed];
  for (const sheet of parsed) {
    if (!SHEETS_WITH_WEBSHOP_CODES.includes(sheet.kind)) continue;
    const targets = [...new Set(sheet.rows.flatMap((r) => Object.keys(r.values).filter((k) => k.startsWith(WEBSHOP_KEY))))].map((k) => k.slice(WEBSHOP_KEY.length));
    const shopByTarget = new Map<string, string>();
    for (const target of targets) {
      const label = target.toUpperCase();
      const byName = webshops.filter((w) => normalizeHeader(w.name) === target);
      const byCountry = webshops.filter((w) => (w.countryCodes ?? []).some((c) => c.toLowerCase() === target));
      const matches = byName.length ? byName : byCountry;
      if (matches.length === 1) shopByTarget.set(target, matches[0].name);
      else if (matches.length === 0) {
        issues.push({ sheet: sheet.name, row: null, level: "error", message: `No webshop for ${label}. Add the country to a webshop in Admin > Webshops, or use the webshop name in the column, e.g. "Code ${webshops[0]?.name ?? "Webshop"}".` });
      } else {
        issues.push({ sheet: sheet.name, row: null, level: "error", message: `More than one webshop for ${label}: ${matches.map((w) => w.name).join(", ")}. Use the webshop name in the column, e.g. "Code ${matches[0].name}".` });
      }
    }
    const rows: ImportRow[] = [];
    for (const r of sheet.rows) {
      for (const [target, shop] of shopByTarget) {
        const code = r.values[`${WEBSHOP_KEY}${target}`];
        if (!code) continue;
        if (code === CLEAR) {
          issues.push({ sheet: r.sheet, row: r.row, level: "warning", message: `Webshop codes cannot be removed here (${shop}). The cell is ignored.` });
          continue;
        }
        rows.push({ sheet: r.sheet, row: r.row, values: { partNumber: r.values.partNumber ?? "", webshop: shop, code } });
      }
    }
    if (rows.length) result.push({ name: `${sheet.name}: webshop codes`, kind: "webshopCodes", rows });
  }
  return { parsed: result, issues };
}

/** Device and part codes from the file, so we only load what's needed from the database. */
export function collectKeys(parsed: ParsedSheet[]): { articleNumbers: string[]; partNumbers: string[] } {
  const articleNumbers = new Set<string>();
  const partNumbers = new Set<string>();
  for (const sheet of parsed) {
    for (const { values } of sheet.rows) {
      if (values.articleNumber) articleNumbers.add(values.articleNumber);
      if (values.partNumber) partNumbers.add(normalizePartNumber(values.partNumber));
      if (values.replacedBy && values.replacedBy !== CLEAR) partNumbers.add(normalizePartNumber(values.replacedBy));
    }
  }
  return { articleNumbers: [...articleNumbers], partNumbers: [...partNumbers] };
}

// ---------------------------------------------------------------------------
// Value helpers
// ---------------------------------------------------------------------------

/** "-" in a cell clears the value; an empty cell keeps the existing value. */
export const CLEAR = "-";

export function normalizePartNumber(value: string): string {
  return value.trim().toUpperCase();
}

const lower = (value: string) => value.trim().toLocaleLowerCase("en");

const LIFECYCLE: Record<string, "ACTIVE" | "DISCONTINUED"> = {
  active: "ACTIVE",
  aktivan: "ACTIVE",
  discontinued: "DISCONTINUED",
  ukinut: "DISCONTINUED",
  "van proizvodnje": "DISCONTINUED",
};

const PART_STATUS: Record<string, "ACTIVE" | "DISCONTINUED" | "ARCHIVED"> = {
  active: "ACTIVE",
  aktivan: "ACTIVE",
  discontinued: "DISCONTINUED",
  ukinut: "DISCONTINUED",
  archived: "ARCHIVED",
  arhiviran: "ARCHIVED",
};

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** Whole number quantity; Excel sometimes sends "2.0". */
function parseQuantity(value: string): number | null {
  if (!value) return 1;
  const number = Number(value.replace(",", "."));
  return Number.isInteger(number) && number >= 1 && number <= 9999 ? number : null;
}

/** Revision from a cell, ignoring case. */
const revisionKey = (label: string | null) => (label ? lower(label) : "");

// ---------------------------------------------------------------------------
// Plan
// ---------------------------------------------------------------------------

export function buildPlan(parsed: ParsedSheet[], snapshot: Snapshot, options: Options): Plan {
  const issues: Issue[] = [];
  const changes: Change[] = [];
  const sheets: SheetSummary[] = [];
  const ops: Operations = {
    createBrands: [],
    updateBrands: [],
    createCategories: [],
    updateCategories: [],
    createParts: [],
    updateParts: [],
    setReplacements: [],
    createProducts: [],
    updateProducts: [],
    createRevisions: [],
    createProductParts: [],
    updateProductParts: [],
    deleteProductParts: [],
    upsertWebshopLinks: [],
  };

  // Copy of the brands: new brands and categories from the file are added here so devices can see them.
  const brands = structuredClone(snapshot.brands);
  const productsByArticle = new Map(snapshot.products.map((p) => [p.articleNumber, p]));
  const partsByNumber = new Map(snapshot.parts.map((p) => [p.partNumber, p]));
  // Devices and parts that will exist after the import (existing + new from the file).
  const newProducts = new Set<string>();
  const newParts = new Set<string>();
  const productExists = (an: string) => productsByArticle.has(an) || newProducts.has(an);
  const partExists = (pn: string) => partsByNumber.has(pn) || newParts.has(pn);

  for (const sheet of parsed) {
    const summary: SheetSummary = { sheet: sheet.name, kind: sheet.kind, rows: sheet.rows.length, create: 0, update: 0, unchanged: 0, delete: 0 };
    sheets.push(summary);
    const ctx: Ctx = { sheet, summary, issues, changes, ops, snapshot, brands, options, productsByArticle, partsByNumber, newProducts, newParts, productExists, partExists };
    if (sheet.kind === "brands") planBrands(ctx);
    else if (sheet.kind === "categories") planCategories(ctx);
    else if (sheet.kind === "products") planProducts(ctx);
    else if (sheet.kind === "parts") planParts(ctx);
    else if (sheet.kind === "productParts") planProductParts(ctx);
    else planWebshopCodes(ctx);
  }

  checkSupersessionLoops(snapshot, ops, issues);
  return { sheets, issues, changes, operations: ops };
}

type Ctx = {
  sheet: ParsedSheet;
  summary: SheetSummary;
  issues: Issue[];
  changes: Change[];
  ops: Operations;
  snapshot: Snapshot;
  brands: Snapshot["brands"];
  options: Options;
  productsByArticle: Map<string, Snapshot["products"][number]>;
  partsByNumber: Map<string, Snapshot["parts"][number]>;
  newProducts: Set<string>;
  newParts: Set<string>;
  productExists: (articleNumber: string) => boolean;
  partExists: (partNumber: string) => boolean;
};

/** Errors for one row; a row with an error is not planned. */
function rowErrors(ctx: Ctx, row: ImportRow) {
  const errors: string[] = [];
  return {
    add: (message: string) => errors.push(message),
    get ok() {
      return errors.length === 0;
    },
    flush() {
      for (const message of errors) ctx.issues.push({ sheet: row.sheet, row: row.row, level: "error", message });
    },
  };
}

/** Optional text field: undefined = unchanged, null = cleared ("-"). */
function optionalText(value: string | undefined, max: number, label: string, errors: { add: (m: string) => void }): string | null | undefined {
  if (!value) return undefined;
  if (value === CLEAR) return null;
  if (value.length > max) {
    errors.add(`${label} is too long (max ${max} characters).`);
    return undefined;
  }
  return value;
}

const TRANSLATION_COLUMNS = [
  ["En", "EN"],
  ["Sl", "SI"],
] as const;

/** EN and SI translations from the file ("Name EN", "Name SI"... columns): undefined = unchanged, null = cleared. */
function translations<K extends string>(
  v: Record<string, string>,
  fields: Record<K, { label: string; max: number }>,
  errors: { add: (m: string) => void },
): Partial<Translations<K>> {
  const out: Record<string, string | null | undefined> = {};
  for (const [field, { label, max }] of Object.entries(fields) as [K, { label: string; max: number }][]) {
    for (const [suffix, code] of TRANSLATION_COLUMNS) out[`${field}${suffix}`] = optionalText(v[`${field}${suffix}`], max, `${label} ${code}`, errors);
  }
  return out as Partial<Translations<K>>;
}

/** For new records: a translation not in the file is empty. */
function filled<T extends Record<string, string | null | undefined>>(values: T): { [P in keyof T]-?: string | null } {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value ?? null])) as { [P in keyof T]-?: string | null };
}

const NO_TRANSLATIONS = { nameEn: null, nameSl: null, descriptionEn: null, descriptionSl: null };

const NAME = { label: "Name", max: 200 };
const DESCRIPTION = { label: "Description", max: 2000 };

/** Fields that differ from the existing ones (only those filled in the file). */
function diff<T extends Record<string, unknown>>(current: T, next: Partial<T>): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(next) as (keyof T)[]) {
    if (next[key] !== undefined && next[key] !== current[key]) out[key] = next[key];
  }
  return out;
}

// --- Brands and categories ---------------------------------------------------

/** "Garden tools > Cultivators" → ["Garden tools", "Cultivators"]. */
export function splitPath(value: string): string[] {
  return value
    .split(">")
    .map((part) => part.trim())
    .filter(Boolean);
}

type CategoryNames = { name: string; nameEn?: string | null; nameSl?: string | null };

/** A category is matched by its Serbian name, and also by its English or Slovenian translation. */
function categoryNameMatches(category: CategoryNames, value: string): boolean {
  const v = lower(value);
  return [category.name, category.nameEn, category.nameSl].some((n) => !!n && lower(n) === v);
}

function findBrand(ctx: Ctx, value: string) {
  return ctx.brands.find((b) => lower(b.name) === lower(value)) ?? ctx.brands.find((b) => b.slug === lower(value));
}

const RECORD_STATUS: Record<string, RecordStatus> = { active: "ACTIVE", aktivan: "ACTIVE", archived: "ARCHIVED", arhiviran: "ARCHIVED" };

/** Description, order and status (shared by brand and category). undefined = unchanged. */
function catalogFields(v: Record<string, string>, errors: { add: (m: string) => void }) {
  const description = optionalText(v.description, 2000, "Description", errors);
  let sortOrder: number | undefined;
  if (v.sortOrder) {
    const number = Number(v.sortOrder);
    if (Number.isInteger(number) && number >= 0 && number <= 100000) sortOrder = number;
    else errors.add(`Order "${v.sortOrder}" is not valid. Use a whole number, 0 or more.`);
  }
  let status: RecordStatus | undefined;
  if (v.status) {
    status = RECORD_STATUS[lower(v.status)];
    if (!status) errors.add(`Status "${v.status}" is not valid. Use Active or Archived.`);
  }
  return { description, ...translations(v, { description: DESCRIPTION }, errors), sortOrder, status };
}

/** Free URL: if taken, add -2, -3... */
function freeSlug(base: string, taken: (slug: string) => boolean): string {
  if (!taken(base)) return base;
  for (let i = 2; ; i++) {
    const slug = `${base.slice(0, 76)}-${i}`;
    if (!taken(slug)) return slug;
  }
}

function planBrands(ctx: Ctx) {
  const seen = new Set<string>();
  for (const row of ctx.sheet.rows) {
    const v = row.values;
    const errors = rowErrors(ctx, row);
    const name = v.name ?? "";
    if (!name) errors.add("Name is empty.");
    else if (name.length > 100) errors.add("Name is too long (max 100 characters).");
    else if (seen.has(lower(name))) errors.add(`Brand ${name} is already in this sheet.`);
    seen.add(lower(name));
    const fields = catalogFields(v, errors);
    const existing = ctx.brands.find((b) => lower(b.name) === lower(name));

    let slug = "";
    if (!existing && name) {
      slug = v.slug ? v.slug.toLowerCase() : slugify(name);
      if (!SLUG_PATTERN.test(slug)) errors.add(`Address "${slug}" is not valid. Use lowercase letters, numbers and dashes.`);
      else {
        const other = ctx.brands.find((b) => b.slug === slug);
        if (other) errors.add(`Address "${slug}" is already used by brand ${other.name}.`);
      }
    }

    errors.flush();
    if (!errors.ok) continue;

    if (!existing) {
      const tempId = `${NEW_ID_PREFIX}brand:${slug}`;
      const data = {
        name,
        slug,
        description: fields.description ?? null,
        ...filled({ descriptionEn: fields.descriptionEn, descriptionSl: fields.descriptionSl }),
        sortOrder: fields.sortOrder ?? 0,
        status: fields.status ?? "ACTIVE",
      };
      ctx.ops.createBrands.push({ ...data, tempId });
      ctx.brands.push({ ...data, id: tempId, categories: [] });
      ctx.summary.create++;
      ctx.changes.push({ sheet: row.sheet, row: row.row, action: "create", text: `New brand ${name}` });
      continue;
    }
    const data = diff(existing, { name, ...fields });
    if (Object.keys(data).length === 0) {
      ctx.summary.unchanged++;
      continue;
    }
    ctx.ops.updateBrands.push({ id: existing.id, data });
    Object.assign(existing, data);
    ctx.summary.update++;
    ctx.changes.push({ sheet: row.sheet, row: row.row, action: "update", text: `Brand ${name}: ${Object.keys(data).join(", ")}` });
  }
}

function planCategories(ctx: Ctx) {
  const seen = new Set<string>();
  for (const row of ctx.sheet.rows) {
    const v = row.values;
    const errors = rowErrors(ctx, row);
    const brand = v.brand ? findBrand(ctx, v.brand) : undefined;
    if (!v.brand) errors.add("Brand is empty.");
    else if (!brand) errors.add(`Brand "${v.brand}" not found. Add it to the Brands sheet or the portal.`);
    const path = splitPath(v.category ?? "");
    if (path.length === 0) errors.add("Category is empty.");
    if (path.some((p) => p.length > 100)) errors.add("Category name is too long (max 100 characters).");
    const key = `${brand?.id}|${path.map(lower).join(">")}`;
    if (path.length && seen.has(key)) errors.add(`Category ${path.join(" > ")} is already in this sheet.`);
    seen.add(key);
    const fields = { ...catalogFields(v, errors), ...translations(v, { name: { label: "Name", max: 100 } }, errors) };
    const explicitSlug = v.slug ? v.slug.toLowerCase() : "";
    if (explicitSlug && !SLUG_PATTERN.test(explicitSlug)) errors.add(`Address "${explicitSlug}" is not valid. Use lowercase letters, numbers and dashes.`);

    // Which levels exist and which need to be created.
    const levels: { name: string; existing?: Snapshot["brands"][number]["categories"][number] }[] = [];
    if (brand && errors.ok) {
      let parentId: string | null = null;
      for (const name of path) {
        // First by Serbian name, then by translation ("Cultivators" finds "Kultivatori").
        const siblings = brand.categories.filter((c) => c.parentId === parentId);
        const found: Snapshot["brands"][number]["categories"][number] | undefined =
          siblings.find((c) => lower(c.name) === lower(name)) ?? siblings.find((c) => categoryNameMatches(c, name));
        levels.push({ name, existing: found });
        if (!found) break;
        parentId = found.id;
      }
      const lastNew = !(levels.length === path.length && levels.at(-1)!.existing);
      if (lastNew && explicitSlug) {
        const other = brand.categories.find((c) => c.slug === explicitSlug);
        if (other) errors.add(`Address "${explicitSlug}" is already used by category ${other.name} in ${brand.name}.`);
      }
    }

    errors.flush();
    if (!errors.ok || !brand) continue;

    let parentId: string | null = null;
    for (let i = 0; i < path.length; i++) {
      const isLast = i === path.length - 1;
      const level = levels[i];
      if (level?.existing) {
        parentId = level.existing.id;
        if (!isLast) continue;
        const data = diff(level.existing, fields);
        if (Object.keys(data).length === 0) {
          ctx.summary.unchanged++;
          continue;
        }
        if (level.existing.id.startsWith(NEW_ID_PREFIX)) {
          // Created earlier in this sheet (as a path level): just fill in the data.
          Object.assign(ctx.ops.createCategories.find((c) => c.tempId === level.existing!.id)!, data);
        } else {
          ctx.ops.updateCategories.push({ id: level.existing.id, data });
        }
        Object.assign(level.existing, data);
        ctx.summary.update++;
        ctx.changes.push({ sheet: row.sheet, row: row.row, action: "update", text: `Category ${brand.name}: ${path.join(" > ")}: ${Object.keys(data).join(", ")}` });
        continue;
      }
      const name = path[i];
      const slug = isLast && explicitSlug ? explicitSlug : freeSlug(slugify(name) || "category", (s) => brand.categories.some((c) => c.slug === s));
      const tempId = `${NEW_ID_PREFIX}category:${brand.id}:${slug}`;
      const translated = filled({
        nameEn: isLast ? fields.nameEn : null,
        nameSl: isLast ? fields.nameSl : null,
        descriptionEn: isLast ? fields.descriptionEn : null,
        descriptionSl: isLast ? fields.descriptionSl : null,
      });
      const data = isLast
        ? { name, slug, description: fields.description ?? null, ...translated, sortOrder: fields.sortOrder ?? 0, status: fields.status ?? ("ACTIVE" as const) }
        : { name, slug, description: null, ...translated, sortOrder: 0, status: "ACTIVE" as const };
      ctx.ops.createCategories.push({ ...data, tempId, brandId: brand.id, parentId });
      brand.categories.push({ ...data, id: tempId, parentId });
      ctx.changes.push({ sheet: row.sheet, row: row.row, action: "create", text: `New category ${brand.name}: ${path.slice(0, i + 1).join(" > ")}` });
      if (isLast) ctx.summary.create++;
      parentId = tempId;
    }
  }
}

// --- Devices ---------------------------------------------------------------

function findCategory(brand: Snapshot["brands"][number], value: string): { id?: string; error?: string } {
  const byId = new Map(brand.categories.map((c) => [c.id, c]));
  const path = splitPath(value);
  type Category = Snapshot["brands"][number]["categories"][number];
  const byPath = (matches: (c: Category, part: string) => boolean) =>
    brand.categories.filter((c) => {
      // The path matches from the bottom up: the last part is the category itself, its parents before it.
      let current: Category | undefined = c;
      for (let i = path.length - 1; i >= 0; i--) {
        if (!current || !matches(current, path[i])) return false;
        current = current.parentId ? byId.get(current.parentId) : undefined;
      }
      return true;
    });
  // First by Serbian name or URL, then also by English or Slovenian name.
  const bySerbianName = byPath((c, part) => lower(c.name) === lower(part) || c.slug === lower(part));
  const candidates = bySerbianName.length ? bySerbianName : byPath((c, part) => categoryNameMatches(c, part) || c.slug === lower(part));
  if (candidates.length === 1) return { id: candidates[0].id };
  if (candidates.length === 0) return { error: `Category "${value}" not found in brand ${brand.name}.` };
  return { error: `Category "${value}" exists more than once in brand ${brand.name}. Write the path, e.g. "Program > ${path.at(-1)}".` };
}

function planProducts(ctx: Ctx) {
  const seen = new Set<string>();
  for (const row of ctx.sheet.rows) {
    const v = row.values;
    const errors = rowErrors(ctx, row);
    const articleNumber = v.articleNumber ?? "";
    if (!articleNumber) errors.add("Article number is empty.");
    else if (articleNumber.length > 100) errors.add("Article number is too long.");
    else if (seen.has(articleNumber)) errors.add(`Article number ${articleNumber} is already in this sheet.`);
    seen.add(articleNumber);
    const existing = ctx.productsByArticle.get(articleNumber);

    const name = optionalText(v.name, 200, "Name", errors);
    const modelDesignation = optionalText(v.modelDesignation, 100, "Model designation", errors);
    const description = optionalText(v.description, 5000, "Description", errors);
    const translated = translations(v, { name: NAME, description: { ...DESCRIPTION, max: 5000 } }, errors);
    const oemDesignation = optionalText(v.oemDesignation, 100, "OEM designation", errors);
    const oemManufacturer = optionalText(v.oemManufacturer, 200, "OEM manufacturer", errors);
    let ean = optionalText(v.ean, 14, "EAN", errors);
    if (ean && !/^(\d{8}|\d{12,14})$/.test(ean)) {
      errors.add("EAN has 8, 12, 13 or 14 digits.");
      ean = undefined;
    }
    let lifecycleStatus: "ACTIVE" | "DISCONTINUED" | undefined;
    if (v.lifecycleStatus) {
      lifecycleStatus = LIFECYCLE[lower(v.lifecycleStatus)];
      if (!lifecycleStatus) errors.add(`Lifecycle status "${v.lifecycleStatus}" is not valid. Use Active or Discontinued.`);
    }

    let brand: Snapshot["brands"][number] | undefined;
    if (v.brand) {
      brand = findBrand(ctx, v.brand);
      if (!brand) errors.add(`Brand "${v.brand}" not found. Add it in Admin > Brands first.`);
      else if (existing && existing.brandId !== brand.id) errors.add("The product has another brand in the portal. Change the brand in the admin panel.");
    } else if (existing) {
      brand = ctx.brands.find((b) => b.id === existing.brandId);
    }
    let categoryId: string | undefined;
    if (v.category && brand) {
      const found = findCategory(brand, v.category);
      if (found.error) errors.add(found.error);
      categoryId = found.id;
    }

    if (!existing) {
      if (!name) errors.add("Name is required for a new product.");
      if (!modelDesignation) errors.add("Model designation is required for a new product.");
      if (!v.brand) errors.add("Brand is required for a new product.");
      if (!v.category) errors.add("Category is required for a new product.");
    } else if (name === null || modelDesignation === null) {
      errors.add("Name and model designation cannot be cleared.");
    }

    errors.flush();
    if (!errors.ok) continue;

    if (!existing) {
      ctx.ops.createProducts.push({
        articleNumber,
        name: name!,
        modelDesignation: modelDesignation!,
        brandId: brand!.id,
        description: description ?? null,
        ...filled({ nameEn: translated.nameEn, nameSl: translated.nameSl, descriptionEn: translated.descriptionEn, descriptionSl: translated.descriptionSl }),
        oemDesignation: oemDesignation ?? null,
        oemManufacturer: oemManufacturer ?? null,
        ean: ean ?? null,
        lifecycleStatus: lifecycleStatus ?? "ACTIVE",
        categoryId: categoryId!,
      });
      ctx.newProducts.add(articleNumber);
      ctx.summary.create++;
      ctx.changes.push({ sheet: row.sheet, row: row.row, action: "create", text: `New product ${articleNumber} ${name} (draft)` });
      continue;
    }

    const data = diff(existing, { name: name ?? undefined, modelDesignation: modelDesignation ?? undefined, description, ...translated, oemDesignation, oemManufacturer, ean, lifecycleStatus });
    const primary = existing.categoryLinks.find((l) => l.isPrimary)?.categoryId ?? null;
    const primaryCategoryId = categoryId && categoryId !== primary ? categoryId : null;
    const fields = Object.keys(data).concat(primaryCategoryId ? ["category"] : []);
    if (fields.length === 0) {
      ctx.summary.unchanged++;
      continue;
    }
    ctx.ops.updateProducts.push({ id: existing.id, data, primaryCategoryId });
    ctx.summary.update++;
    ctx.changes.push({ sheet: row.sheet, row: row.row, action: "update", text: `Product ${articleNumber}: ${fields.join(", ")}` });
  }
}

// --- Parts -----------------------------------------------------------------

function planParts(ctx: Ctx) {
  const seen = new Set<string>();
  const replacements: { row: ImportRow; partNumber: string; value: string }[] = [];

  for (const row of ctx.sheet.rows) {
    const v = row.values;
    const errors = rowErrors(ctx, row);
    const partNumber = normalizePartNumber(v.partNumber ?? "");
    if (!partNumber) errors.add("Part number is empty.");
    else if (partNumber.length > 50) errors.add("Part number is too long.");
    else if (seen.has(partNumber)) errors.add(`Part number ${partNumber} is already in this sheet.`);
    seen.add(partNumber);
    const existing = ctx.partsByNumber.get(partNumber);

    const name = optionalText(v.name, 200, "Name", errors);
    const description = optionalText(v.description, 2000, "Description", errors);
    const translated = translations(v, { name: NAME, description: DESCRIPTION }, errors);
    const oemPartNumber = optionalText(v.oemPartNumber, 50, "OEM part number", errors);
    const oemManufacturer = optionalText(v.oemManufacturer, 100, "OEM manufacturer", errors);
    const supersessionNote = optionalText(v.supersessionNote, 500, "Replacement note", errors);
    const compatibleWith = optionalText(v.compatibleWith, COMPATIBLE_MAX, "Compatible with", errors);
    const partCategoryId = partCategoryFrom(ctx, v.partCategory, errors);
    let status: PartData["status"] | undefined;
    if (v.status) {
      status = PART_STATUS[lower(v.status)];
      if (!status) errors.add(`Status "${v.status}" is not valid. Use Active, Discontinued or Archived.`);
    }
    if (!existing && !name) errors.add("Name is required for a new part.");
    if (existing && name === null) errors.add("Name cannot be cleared.");


    errors.flush();
    if (!errors.ok) continue;
    if (v.replacedBy) replacements.push({ row, partNumber, value: v.replacedBy });

    if (!existing) {
      ctx.ops.createParts.push({
        partNumber,
        name: name!,
        description: description ?? null,
        ...filled({ nameEn: translated.nameEn, nameSl: translated.nameSl, descriptionEn: translated.descriptionEn, descriptionSl: translated.descriptionSl }),
        oemPartNumber: oemPartNumber ?? null,
        oemManufacturer: oemManufacturer ?? null,
        compatibleWith: compatibleWith ?? null,
        ...(partCategoryId ? { partCategoryId } : {}),
        status: status ?? "ACTIVE",
        supersessionNote: supersessionNote ?? null,
      });
      ctx.newParts.add(partNumber);
      ctx.summary.create++;
      const replacement = v.replacedBy && v.replacedBy !== CLEAR ? `, replaced by ${normalizePartNumber(v.replacedBy)}` : "";
      ctx.changes.push({ sheet: row.sheet, row: row.row, action: "create", text: `New part ${partNumber} ${name}${replacement}` });
      continue;
    }
    const data = diff({ ...existing, partCategoryId: existing.partCategoryId ?? null }, { name: name ?? undefined, description, ...translated, oemPartNumber, oemManufacturer, compatibleWith, partCategoryId, status, supersessionNote });

    const replacedBy = v.replacedBy ? (v.replacedBy === CLEAR ? null : normalizePartNumber(v.replacedBy)) : undefined;
    // The preview says "part category", not the database field name.
    const fields = Object.keys(data)
      .map((key) => (key === "partCategoryId" ? "part category" : key))
      .concat(replacedBy !== undefined && replacedBy !== existing.replacedByNumber ? ["replaced by"] : []);
    if (fields.length === 0) {
      ctx.summary.unchanged++;
      continue;
    }
    if (Object.keys(data).length) ctx.ops.updateParts.push({ id: existing.id, data });
    ctx.summary.update++;
    ctx.changes.push({ sheet: row.sheet, row: row.row, action: "update", text: `Part ${partNumber}: ${fields.join(", ")}` });
  }

  // Replacement parts only once all parts from the sheet are known.
  for (const { row, partNumber, value } of replacements) {
    const existing = ctx.partsByNumber.get(partNumber);
    if (value === CLEAR) {
      if (existing?.replacedByNumber) ctx.ops.setReplacements.push({ partNumber, replacedByNumber: null });
      continue;
    }
    const target = normalizePartNumber(value);
    if (target === partNumber) {
      ctx.issues.push({ sheet: row.sheet, row: row.row, level: "error", message: "A part cannot be replaced by itself." });
    } else if (!ctx.partExists(target)) {
      ctx.issues.push({ sheet: row.sheet, row: row.row, level: "error", message: `Replacement part ${target} not found. Add it to this sheet or the portal.` });
    } else if (existing?.replacedByNumber !== target) {
      ctx.ops.setReplacements.push({ partNumber, replacedByNumber: target });
    }
  }
}

/**
 * Part category from the "Part category" column: undefined = unchanged, null = cleared ("-").
 * Must be the last level of the tree (subgroup).
 */
function partCategoryFrom(ctx: Ctx, value: string | undefined, errors: { add: (m: string) => void }): string | null | undefined {
  if (!value) return undefined;
  if (value === CLEAR) return null;
  const categories = ctx.snapshot.partCategories ?? [];
  const found = findPartCategory(categories, value);
  if ("error" in found) {
    errors.add(found.error);
    return undefined;
  }
  if (categories.some((c) => c.parentId === found.category.id)) {
    const path = partCategoryPath(categories, found.category.id);
    errors.add(`Part category "${path}" has subgroups. Choose one of them (the last level).`);
    return undefined;
  }
  return found.category.id;
}

/** Replacements must not create a loop (A → B → A), including with replacements already in the portal. */
function checkSupersessionLoops(snapshot: Snapshot, ops: Operations, issues: Issue[]) {
  if (ops.setReplacements.length === 0) return;
  const next = new Map(snapshot.supersessions);
  for (const r of ops.setReplacements) {
    if (r.replacedByNumber) next.set(r.partNumber, r.replacedByNumber);
    else next.delete(r.partNumber);
  }
  for (const r of ops.setReplacements) {
    const seen = new Set<string>([r.partNumber]);
    let current = r.replacedByNumber;
    while (current) {
      if (seen.has(current)) {
        issues.push({ sheet: "", row: null, level: "error", message: `Replacement loop: ${[...seen, current].join(" → ")}.` });
        return;
      }
      seen.add(current);
      current = next.get(current) ?? null;
    }
  }
}

// --- Device parts lists --------------------------------------------------

function planProductParts(ctx: Ctx) {
  const seen = new Set<string>();
  const newRevisions = new Set<string>();
  // Existing rows the file "covered" (for replacing the whole list) and the number of new rows per device.
  const matched = new Set<string>();
  const touchedProducts = new Set<string>();
  const appended = new Map<string, number>();
  // Data saved on the part itself (OEM, name translations, compatible devices), by part number.
  // The first row where the field is filled wins; a different value in a later row gives a warning.
  const partFields = new Map<string, { row: ImportRow; data: Partial<PartFields> }>();

  ctx.sheet.rows.forEach((row, index) => {
    const v = row.values;
    const errors = rowErrors(ctx, row);
    const articleNumber = v.articleNumber ?? "";
    const partNumber = normalizePartNumber(v.partNumber ?? "");
    const revisionLabel = v.revision || null;
    const position = v.position || null;
    const quantity = parseQuantity(v.quantity ?? "");
    const notes = optionalText(v.notes, 500, "Notes", errors);
    const drawingTitle = v.drawing ?? "";
    const oemPartNumber = optionalText(v.oemPartNumber, 50, "OEM part number", errors);
    const oemManufacturer = optionalText(v.oemManufacturer, 100, "OEM manufacturer", errors);
    const translated = translations(v, { partName: { label: "Part name", max: 200 } }, errors);
    const compatibleWith = optionalText(v.compatibleWith, COMPATIBLE_MAX, "Compatible with", errors);

    if (!articleNumber) errors.add("Article number is empty.");
    else if (!ctx.productExists(articleNumber)) errors.add(`Product ${articleNumber} not found. Add it to the Products sheet or the portal.`);
    if (!partNumber) errors.add("Part number is empty.");
    else if (partNumber.length > 50) errors.add("Part number is too long.");
    if (position && position.length > 20) errors.add("Position is too long (max 20 characters).");
    if (revisionLabel && revisionLabel.length > 50) errors.add("Revision is too long (max 50 characters).");
    if (quantity === null) errors.add(`Quantity "${v.quantity}" is not valid. Use a whole number from 1 to 9999.`);

    let createPart = false;
    if (partNumber && !ctx.partExists(partNumber)) {
      if (!v.partName) errors.add(`Part ${partNumber} not found. Add it to the Parts sheet, or fill in Part name to create it.`);
      else if (v.partName.length > 200) errors.add("Part name is too long.");
      else createPart = true;
    }

    const key = [articleNumber, revisionKey(revisionLabel), lower(position ?? ""), partNumber, lower(drawingTitle)].join("|");
    if (errors.ok && seen.has(key)) errors.add("The same part, position and revision is already in this sheet for this product.");
    seen.add(key);

    errors.flush();
    if (!errors.ok) return;

    if (createPart) {
      ctx.ops.createParts.push({
        partNumber,
        name: v.partName,
        ...NO_TRANSLATIONS,
        description: null,
        oemPartNumber: null,
        oemManufacturer: null,
        compatibleWith: null,
        status: "ACTIVE",
        supersessionNote: null,
      });
      ctx.newParts.add(partNumber);
      ctx.changes.push({ sheet: row.sheet, row: row.row, action: "create", text: `New part ${partNumber} ${v.partName}` });
    }

    // OEM data, name translations and "Compatible with" are saved on the part itself (they apply to every device with that part).
    const fields: Partial<PartFields> = { oemPartNumber, oemManufacturer, nameEn: translated.partNameEn, nameSl: translated.partNameSl, compatibleWith };
    let conflict = false;
    const entry = partFields.get(partNumber) ?? { row, data: {} };
    for (const key of PART_FIELD_KEYS) {
      const value = fields[key];
      if (value === undefined) continue;
      if (entry.data[key] === undefined) entry.data[key] = value;
      else if (entry.data[key] !== value) conflict = true;
    }
    partFields.set(partNumber, entry);
    if (conflict) {
      ctx.issues.push({ sheet: row.sheet, row: row.row, level: "warning", message: `Part ${partNumber} has different data in an earlier row. The earlier row is used.` });
    }

    const product = ctx.productsByArticle.get(articleNumber);
    touchedProducts.add(articleNumber);
    let revisionId: string | null = null;
    if (revisionLabel) {
      const revision = product?.revisions.find((r) => revisionKey(r.label) === revisionKey(revisionLabel));
      if (revision) revisionId = revision.id;
      else {
        const revKey = `${articleNumber}|${revisionKey(revisionLabel)}`;
        if (!newRevisions.has(revKey)) {
          newRevisions.add(revKey);
          ctx.ops.createRevisions.push({ articleNumber, label: revisionLabel });
          ctx.changes.push({ sheet: row.sheet, row: row.row, action: "create", text: `New revision "${revisionLabel}" of ${articleNumber} (draft)` });
          ctx.issues.push({ sheet: row.sheet, row: row.row, level: "warning", message: `Revision "${revisionLabel}" does not exist for ${articleNumber}. It will be created as a draft.` });
        }
      }
    }

    // Drawing by name (Serbian, English or Slovenian). undefined = unchanged, null = no drawing.
    let drawingId: string | null | undefined;
    if (drawingTitle === "-") drawingId = null;
    else if (drawingTitle) {
      const wanted = lower(drawingTitle);
      const drawing = product?.drawings.find((d) => [d.title, d.titleEn, d.titleSl].some((t) => t && lower(t) === wanted));
      if (drawing) drawingId = drawing.id;
      else {
        const names = product?.drawings.map((d) => d.title).join(", ") || "none yet";
        ctx.issues.push({
          sheet: row.sheet,
          row: row.row,
          level: "warning",
          message: `Drawing "${drawingTitle}" not found for ${articleNumber} (drawings: ${names}). The row is imported without changing the drawing.`,
        });
      }
    }

    // Existing row with the same device, revision, position and part (if there are several, the one on the same drawing first).
    const candidates = (product?.parts ?? []).filter(
      (p) =>
        !matched.has(p.id) &&
        p.partNumber === partNumber &&
        lower(p.position ?? "") === lower(position ?? "") &&
        (revisionLabel ? p.revisionId !== null && p.revisionId === revisionId : p.revisionId === null),
    );
    const existing = (drawingId !== undefined ? candidates.find((p) => p.drawingId === drawingId) : undefined) ?? candidates[0];
    const label = `${articleNumber}${revisionLabel ? ` rev. ${revisionLabel}` : ""}: pos. ${position ?? "–"} ${partNumber}`;

    if (existing) {
      matched.add(existing.id);
      const sortOrder = ctx.options.replaceLists ? index : existing.sortOrder;
      const nextNotes = notes === undefined ? existing.notes : notes;
      const nextDrawing = drawingId === undefined ? existing.drawingId : drawingId;
      const changed: string[] = [];
      if (existing.quantity !== quantity) changed.push(`quantity ${existing.quantity} → ${quantity}`);
      if (existing.notes !== nextNotes) changed.push("notes");
      if (existing.drawingId !== nextDrawing) changed.push("drawing");
      if (changed.length || sortOrder !== existing.sortOrder) {
        ctx.ops.updateProductParts.push({ id: existing.id, quantity: quantity!, notes: nextNotes, drawingId: nextDrawing, sortOrder });
      }
      if (changed.length) {
        ctx.summary.update++;
        ctx.changes.push({ sheet: row.sheet, row: row.row, action: "update", text: `${label}: ${changed.join(", ")}` });
      } else ctx.summary.unchanged++;
      return;
    }

    const start = ctx.options.replaceLists ? 0 : (product?.parts.reduce((max, p) => Math.max(max, p.sortOrder + 1), 0) ?? 0);
    const count = appended.get(articleNumber) ?? 0;
    appended.set(articleNumber, count + 1);
    ctx.ops.createProductParts.push({
      articleNumber,
      revisionLabel,
      partNumber,
      position,
      quantity: quantity!,
      notes: notes ?? null,
      drawingId: drawingId ?? null,
      sortOrder: ctx.options.replaceLists ? index : start + count,
    });
    ctx.summary.create++;
    ctx.changes.push({ sheet: row.sheet, row: row.row, action: "create", text: `${label} × ${quantity}` });
  });

  // Part data from the sheet: an existing part is updated, a new part (from this or the Parts sheet) gets it when created.
  for (const [partNumber, { row, data }] of partFields) {
    const existingPart = ctx.partsByNumber.get(partNumber);
    if (existingPart) {
      const changed = diff(existingPart, data);
      if (Object.keys(changed).length) {
        ctx.ops.updateParts.push({ id: existingPart.id, data: changed });
        ctx.changes.push({ sheet: row.sheet, row: row.row, action: "update", text: `Part ${partNumber}: ${Object.keys(changed).join(", ")}` });
      }
    } else {
      const newPart = ctx.ops.createParts.find((p) => p.partNumber === partNumber);
      if (newPart) Object.assign(newPart, Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)));
    }
  }

  // Replace the whole list: the device's rows that aren't in the file are deleted.
  if (ctx.options.replaceLists) {
    for (const articleNumber of touchedProducts) {
      const product = ctx.productsByArticle.get(articleNumber);
      for (const p of product?.parts ?? []) {
        if (matched.has(p.id)) continue;
        ctx.ops.deleteProductParts.push(p.id);
        ctx.summary.delete++;
        ctx.changes.push({ sheet: ctx.sheet.name, row: null, action: "delete", text: `${articleNumber}: remove pos. ${p.position ?? "–"} ${p.partNumber}` });
      }
    }
  }
}

// --- Webshop part numbers -------------------------------------------------

function planWebshopCodes(ctx: Ctx) {
  const seen = new Set<string>();
  const links = new Map(ctx.snapshot.webshopLinks.map((l) => [`${l.partNumber}|${l.webshopId}`, l]));
  const shopNames = ctx.snapshot.webshops.map((w) => w.name).join(", ") || "none yet";

  for (const row of ctx.sheet.rows) {
    const v = row.values;
    const errors = rowErrors(ctx, row);
    const partNumber = normalizePartNumber(v.partNumber ?? "");
    const found = v.webshop ? findWebshop(ctx.snapshot.webshops, v.webshop) : [];
    const shop = found.length === 1 ? found[0] : undefined;
    const code = v.code ?? "";

    if (!partNumber) errors.add("Part number is empty.");
    else if (!ctx.partExists(partNumber)) errors.add(`Part ${partNumber} not found. Add it to the Parts sheet or the portal.`);
    if (!v.webshop) errors.add("Webshop is empty.");
    else if (found.length === 0) errors.add(`Webshop "${v.webshop}" not found. Webshops: ${shopNames}.`);
    else if (!shop) errors.add(`More than one webshop for ${v.webshop}: ${found.map((w) => w.name).join(", ")}. Write the webshop name.`);
    if (!code) errors.add("Code is empty.");
    else if (code.length > 100) errors.add("Code is too long (max 100 characters).");
    const url = optionalText(v.url, 1000, "URL", errors);
    if (url && !isHttpUrl(url)) errors.add("URL must start with https://");
    const externalId = optionalText(v.externalId, 100, "External ID", errors);
    const key = `${partNumber}|${shop?.id}`;
    if (errors.ok && seen.has(key)) errors.add(`Part ${partNumber} is already in this sheet for ${shop!.name}.`);
    seen.add(key);

    errors.flush();
    if (!errors.ok) continue;

    const existing = links.get(key);
    const next = {
      partNumber,
      webshopId: shop!.id,
      articleCode: code,
      url: url === undefined ? (existing?.url ?? null) : url,
      externalId: externalId === undefined ? (existing?.externalId ?? null) : externalId,
    };
    if (existing) {
      const changed = (["articleCode", "url", "externalId"] as const).filter((f) => existing[f] !== next[f]);
      if (changed.length === 0) {
        ctx.summary.unchanged++;
        continue;
      }
      ctx.ops.upsertWebshopLinks.push({ ...next, exists: true });
      ctx.summary.update++;
      ctx.changes.push({ sheet: row.sheet, row: row.row, action: "update", text: `${partNumber} on ${shop!.name}: ${changed.join(", ")}` });
    } else {
      ctx.ops.upsertWebshopLinks.push({ ...next, exists: false });
      ctx.summary.create++;
      ctx.changes.push({ sheet: row.sheet, row: row.row, action: "create", text: `${partNumber} on ${shop!.name}: code ${code}` });
    }
  }
}

/** Webshop by name, and if no such name exists, by country (RS, BA, SI). Several results: the country has several webshops. */
function findWebshop(webshops: Snapshot["webshops"], value: string): Snapshot["webshops"] {
  const byName = webshops.filter((w) => lower(w.name) === lower(value));
  if (byName.length) return byName.slice(0, 1);
  return webshops.filter((w) => (w.countryCodes ?? []).some((c) => lower(c) === lower(value)));
}

/** Whether the plan can run: no errors and at least one change. */
export function canApply(plan: Plan): boolean {
  return plan.changes.length > 0 && !plan.issues.some((i) => i.level === "error");
}
