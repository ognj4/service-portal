// Sheet types in the import file and their columns. Columns are recognized by the name in the first row,
// ignoring case, spaces and accents, and Serbian names are accepted too.
// Pure functions, no database.

export type ImportKind = "brands" | "categories" | "products" | "parts" | "productParts" | "webshopCodes";

export type ColumnDef = { key: string; label: string; aliases: string[]; required?: boolean; help: string };

export type KindDef = { kind: ImportKind; sheetName: string; sheetAliases: string[]; title: string; columns: ColumnDef[] };

const articleNumber: ColumnDef = {
  key: "articleNumber",
  label: "Article number",
  aliases: ["article no", "article", "sifra artikla", "artikal", "product article number"],
  required: true,
  help: "Article number of the product (must be unique in the portal).",
};

const partNumber: ColumnDef = {
  key: "partNumber",
  label: "Part number",
  aliases: ["part no", "part", "sifra dela", "deo"],
  required: true,
  help: "Our part number.",
};

const description: ColumnDef = { key: "description", label: "Description", aliases: ["opis"], help: "" };

/** Field translations to English and Slovenian: "Name EN" and "Name SI" columns ("naziv_en", "name_sl"... work too). */
function translations(key: string, label: string, aliases: string[]): ColumnDef[] {
  const names = [label, key, ...aliases];
  return [
    {
      key: `${key}En`,
      label: `${label} EN`,
      aliases: names.flatMap((n) => [`${n} en`, `${n} english`, `${n} engleski`]),
      help: "English translation. Empty = keep the current translation; the Serbian text is shown until there is one.",
    },
    {
      key: `${key}Sl`,
      label: `${label} SI`,
      aliases: names.flatMap((n) => [`${n} sl`, `${n} si`, `${n} slo`, `${n} slovenian`, `${n} slovenacki`]),
      help: "Slovenian translation. Empty = keep the current translation; the Serbian text is shown until there is one.",
    },
  ];
}

const nameTranslations = translations("name", "Name", ["naziv"]);
const descriptionTranslations = translations("description", "Description", ["opis"]);
const order: ColumnDef = { key: "sortOrder", label: "Order", aliases: ["sort order", "redosled"], help: "Whole number; smaller is shown first. 0 if empty." };
/** Key of the webshop part number column: "webshop:rs" for "Code RS", "webshop:<name>" for "Code <webshop name>". */
export const WEBSHOP_KEY = "webshop:";

/** Countries for the "Code RS", "Code BA", "Code SI" columns (Parts and Product parts sheets). */
export const WEBSHOP_COUNTRIES = ["RS", "BA", "SI"];

const webshopCodeColumns: ColumnDef[] = WEBSHOP_COUNTRIES.map((country) => ({
  key: `${WEBSHOP_KEY}${country.toLowerCase()}`,
  label: `Code ${country}`,
  aliases: [`sifra ${country}`, `${country} code`, `${country} sifra`, `webshop code ${country}`],
  help: "Code of the part on the webshop of this country (set in Admin > Webshops). Empty = keep the current code.",
}));

const oemPartNumberColumn: ColumnDef = {
  key: "oemPartNumber",
  label: "OEM part number",
  aliases: ["oem number", "oem", "oem sifra", "fabricka sifra"],
  help: 'Factory part number of the manufacturer. Empty = keep the current value; "-" clears it.',
};

const oemManufacturerColumn: ColumnDef = {
  key: "oemManufacturer",
  label: "OEM manufacturer",
  aliases: ["manufacturer", "proizvodjac", "oem proizvodjac", "proizvodjac dela", "fabrika"],
  help: 'Manufacturer of the part. Empty = keep the current value; "-" clears it.',
};

/** Compatible devices of a part (Parts and Product parts sheets): free text, saved on the part. */
const compatibleColumn: ColumnDef = {
  key: "compatibleWith",
  label: "Compatible with",
  aliases: [
    "compatible products",
    "compatibleproducts",
    "compatible devices",
    "compatible machines",
    "compatibility",
    "fits",
    "kompatibilno sa",
    "kompatibilni uredjaji",
    "kompatibilne masine",
    "kompatibilnost",
    "odgovara za",
  ],
  help: 'Free text: the devices this part fits, also old machines that are not in the portal (e.g. "VTB 850, VTB 950, K-12"). Empty = keep the current text; "-" clears it.',
};

/** Part category from the "Part categories" tree (Parts sheet only). */
const partCategoryColumn: ColumnDef = {
  key: "partCategory",
  label: "Part category",
  aliases: ["category", "part group", "kategorija", "kategorija dela", "grupa", "grupa dela", "podgrupa", "kategorija rd"],
  help: 'Category of the part from Admin > Part categories, as a path: "Motorni > Filteri > Filteri vazduha" (the last level, a subgroup). The name alone works if it is unique. Empty = keep the current category; "-" removes it.',
};

const recordStatus: ColumnDef = { key: "status", label: "Status", aliases: [], help: "Active or Archived (hidden from users). Active if empty." };

/** Product parts sheet columns that are saved on the part itself. */
const SAVED_ON_PART = "Saved on the part itself, so it applies to every product that uses the part.";

export const KINDS: KindDef[] = [
  {
    kind: "brands",
    sheetName: "Brands",
    sheetAliases: ["brands", "brendovi"],
    title: "Brands",
    columns: [
      { key: "name", label: "Name", aliases: ["naziv", "brand", "brend"], required: true, help: "Brand name. An existing brand with this name is updated." },
      { key: "slug", label: "Address", aliases: ["slug", "url", "adresa"], help: 'Part of the link, e.g. "villager". Made from the name if empty. Used only for new brands.' },
      description,
      ...descriptionTranslations,
      order,
      recordStatus,
    ],
  },
  {
    kind: "categories",
    sheetName: "Categories",
    sheetAliases: ["categories", "kategorije", "programs", "programi"],
    title: "Categories",
    columns: [
      { key: "brand", label: "Brand", aliases: ["brend"], required: true, help: "Brand name (from the portal or the Brands sheet)." },
      {
        key: "category",
        label: "Category",
        aliases: ["kategorija", "category path", "path", "putanja"],
        required: true,
        help: 'Name, or path for a subcategory: "Baštenski alati > Kultivatori". An existing category is also found by its English or Slovenian name. Missing levels of the path are created.',
      },
      { key: "slug", label: "Address", aliases: ["slug", "url", "adresa"], help: "Part of the link. Made from the name if empty. Used only for new categories." },
      ...translations("name", "Name", ["naziv"]).map((c) => ({ ...c, help: `${c.help} Applies to the last level of the path.` })),
      description,
      ...descriptionTranslations,
      order,
      recordStatus,
    ],
  },
  {
    kind: "products",
    sheetName: "Products",
    sheetAliases: ["products", "proizvodi", "uredjaji", "modeli", "models"],
    title: "Products",
    columns: [
      articleNumber,
      { key: "name", label: "Name", aliases: ["naziv", "commercial name", "product name"], help: "Commercial name. Required for new products." },
      { key: "modelDesignation", label: "Model designation", aliases: ["model", "oznaka modela"], help: "Required for new products." },
      { key: "brand", label: "Brand", aliases: ["brend"], help: "Brand name. Required for new products." },
      {
        key: "category",
        label: "Category",
        aliases: ["kategorija", "category path", "vrsta proizvoda"],
        help: 'Category of the brand, by name or path (e.g. "Baštenski alati > Kultivatori"); the English or Slovenian name works too. Required for new products; for an existing product it becomes the main category.',
      },
      ...nameTranslations,
      { key: "description", label: "Description", aliases: ["opis"], help: "" },
      ...descriptionTranslations,
      { key: "oemDesignation", label: "OEM designation", aliases: ["oem oznaka", "factory designation"], help: "" },
      { key: "oemManufacturer", label: "OEM manufacturer", aliases: ["proizvodjac", "manufacturer"], help: "" },
      { key: "ean", label: "EAN", aliases: ["barcode", "barkod"], help: "8, 12, 13 or 14 digits." },
      { key: "lifecycleStatus", label: "Lifecycle status", aliases: ["lifecycle", "status"], help: "Active or Discontinued." },
    ],
  },
  {
    kind: "parts",
    sheetName: "Parts",
    sheetAliases: ["parts", "spare parts", "delovi", "rezervni delovi"],
    title: "Spare parts",
    columns: [
      partNumber,
      {
        key: "name",
        label: "Name RS",
        aliases: ["name", "naziv", "part name", "naziv dela", "name sr", "naziv rs", "naziv sr", "part name rs", "naziv dela rs"],
        help: "Serbian name of the part. Required for new parts.",
      },
      ...nameTranslations,
      { key: "description", label: "Description", aliases: ["opis"], help: "" },
      ...descriptionTranslations,
      oemPartNumberColumn,
      oemManufacturerColumn,
      { key: "status", label: "Status", aliases: [], help: "Active, Discontinued or Archived." },
      { key: "replacedBy", label: "Replaced by", aliases: ["replacement", "replacement part number", "zamenjen sa", "zamena"], help: "Part number of the new part that replaces this one." },
      { key: "supersessionNote", label: "Replacement note", aliases: ["supersession note", "napomena zamene"], help: "" },
      compatibleColumn,
      partCategoryColumn,
      ...webshopCodeColumns,
    ],
  },
  {
    kind: "productParts",
    sheetName: "Product parts",
    sheetAliases: ["product parts", "parts lists", "parts list", "delovi uredjaja", "liste delova", "spisak delova"],
    title: "Product parts lists",
    columns: [
      { ...articleNumber, help: "Article number of the product." },
      { key: "revision", label: "Revision", aliases: ["revizija"], help: "Empty = all revisions. A revision that does not exist yet is created (as draft)." },
      {
        key: "drawing",
        label: "Drawing",
        aliases: ["crtez", "naziv crteza", "drawing title", "drawing name", "risba", "exploded view"],
        help: 'Title of a drawing of this product, as on its Drawings tab (the English or Slovenian title works too). Empty = keep the current drawing (none for a new row); "-" removes the drawing. A title that is not found gives a warning and the row stays without a drawing.',
      },
      { key: "position", label: "Position", aliases: ["pos", "pozicija", "item"], help: 'Number from the drawing, e.g. "12" or "12a".' },
      { ...partNumber, help: "Part number. A new part is created if Part name is filled in." },
      {
        key: "partName",
        label: "Part name RS",
        aliases: ["part name", "naziv dela", "name", "naziv", "name rs", "naziv rs", "part name sr", "naziv dela rs"],
        help: "Serbian name. Needed only for parts that do not exist yet; the name of an existing part is not changed.",
      },
      ...translations("partName", "Part name", ["naziv dela", "name", "naziv"]).map((c) => ({ ...c, help: `${c.help} ${SAVED_ON_PART}` })),
      { key: "quantity", label: "Quantity", aliases: ["qty", "kolicina", "kom"], help: "Whole number, 1 if empty." },
      { key: "notes", label: "Notes", aliases: ["note", "napomena"], help: "" },
      { ...oemPartNumberColumn, help: `${oemPartNumberColumn.help} ${SAVED_ON_PART}` },
      { ...oemManufacturerColumn, help: `${oemManufacturerColumn.help} ${SAVED_ON_PART}` },
      { ...compatibleColumn, help: `${compatibleColumn.help} ${SAVED_ON_PART}` },
      ...webshopCodeColumns,
    ],
  },
  {
    kind: "webshopCodes",
    sheetName: "Webshop codes",
    sheetAliases: ["webshop codes", "webshops", "webshop", "sifre webshop", "webshop sifre"],
    title: "Webshop codes",
    columns: [
      partNumber,
      { key: "webshop", label: "Webshop", aliases: ["shop", "prodavnica"], required: true, help: "Webshop name as in Admin > Webshops, or the country of the webshop: RS, BA or SI." },
      { key: "code", label: "Code", aliases: ["webshop code", "article code", "sifra na webshopu", "sifra"], required: true, help: "Code of the part on that webshop." },
      { key: "url", label: "URL", aliases: ["link"], help: "Exact link to the product. Empty = link from the webshop template." },
      { key: "externalId", label: "External ID", aliases: ["id on webshop", "webshop id"], help: "" },
    ],
  },
];

export const KIND_BY_NAME = Object.fromEntries(KINDS.map((k) => [k.kind, k])) as Record<ImportKind, KindDef>;

/** Sheets that are always skipped (instructions in the template). */
const IGNORED_SHEETS = ["instructions", "uputstvo", "readme", "help"];

/** "Šifra dela" → "sifradela": lower case, no accents, spaces or symbols. */
export function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "dj")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function isIgnoredSheet(name: string): boolean {
  return IGNORED_SHEETS.includes(normalizeHeader(name));
}

/** For each column of the sheet: the field key, or null if the column isn't recognized. */
export function mapHeaders(kind: ImportKind, headers: string[]): (string | null)[] {
  const lookup = new Map<string, string>();
  for (const column of KIND_BY_NAME[kind].columns) {
    for (const name of [column.label, column.key, ...column.aliases]) {
      const key = normalizeHeader(name);
      if (!lookup.has(key)) lookup.set(key, column.key);
    }
  }
  const used = new Set<string>();
  return headers.map((header) => {
    const key = lookup.get(normalizeHeader(header));
    if (!key || used.has(key)) return null;
    used.add(key);
    return key;
  });
}

/**
 * Sheet type: first by sheet name (as in the template), and if the name isn't known, by its columns.
 * null: the sheet wasn't recognized.
 */
export function detectKind(sheetName: string, headers: string[]): ImportKind | null {
  const byName = KINDS.find((k) => k.sheetAliases.some((alias) => normalizeHeader(alias) === normalizeHeader(sheetName)));
  if (byName) return byName.kind;

  const has = (kind: ImportKind, ...keys: string[]) => {
    const mapped = new Set(mapHeaders(kind, headers));
    return keys.every((key) => mapped.has(key));
  };
  if (has("webshopCodes", "partNumber", "webshop", "code")) return "webshopCodes";
  if (has("productParts", "articleNumber", "partNumber")) return "productParts";
  if (has("products", "articleNumber", "modelDesignation") || has("products", "articleNumber", "brand")) return "products";
  if (has("categories", "brand", "category")) return "categories";
  if (has("parts", "partNumber", "name")) return "parts";
  return null;
}
