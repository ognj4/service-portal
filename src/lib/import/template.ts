// Šablon za uvoz: Excel sa po jednim listom za svaku vrstu podataka i listom "Instructions".
import "server-only";
import ExcelJS from "exceljs";
import { KINDS, WEBSHOP_KEY } from "./columns";

/** Kolone sa šiframa su tekstualne, da Excel ne skine nule sa početka (0012 → 12). */
const TEXT_COLUMNS = new Set(["articleNumber", "partNumber", "replacedBy", "position", "ean", "code", "revision", "oemPartNumber"]);
const isTextColumn = (key: string) => TEXT_COLUMNS.has(key) || key.startsWith(WEBSHOP_KEY);

export async function buildTemplate(): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Service Portal";

  const help = workbook.addWorksheet("Instructions");
  help.columns = [{ width: 22 }, { width: 22 }, { width: 100 }];
  const lines: (string | [string, string, string])[] = [
    "How to import",
    "Fill in the sheets you need and delete or leave empty the others. Sheet names can stay as they are.",
    "Row 1 of each sheet is the header. Columns can be in any order; columns that are not in this template are ignored.",
    "Empty cell = keep the current value in the portal. A dash (-) clears an optional value.",
    "Existing products are matched by article number, parts by part number. Nothing is imported until you check the preview and confirm.",
    "If any row has an error, nothing is imported. Fix the file and upload it again.",
    "New products and new revisions are created as drafts: publish them in the admin panel.",
    'Categories: write the Serbian name, or the path for a subcategory, e.g. "Baštenski alati > Kultivatori". The English or Slovenian name also finds an existing category. Missing levels are created.',
    'Webshop codes: in the Parts and Product parts sheets, columns "Code RS", "Code BA" and "Code SI" link the part to the webshop of that country (set in Admin > Webshops). Add a column like "Code <webshop name>" for any other webshop. In the Webshop codes sheet, Webshop can be the webshop name or the country (RS, BA, SI).',
    'Translations: columns ending in RS hold the Serbian text, columns ending in EN and SI (e.g. "Name EN", "Part name SI", "Description SI") the English and Slovenian text. Where a translation is empty, the Serbian text is shown.',
    'Compatible with: in the Parts and Product parts sheets, free text with the devices the part fits, also old machines that are not in the portal (e.g. "VTB 850, VTB 950, K-12"). Empty = keep the current text; "-" clears it.',
    'Part category: in the Parts sheet, the category from Admin > Part categories as a path, e.g. "Motorni > Filteri > Filteri vazduha". Use the last level (subgroup). The name alone is enough when it is unique. "-" removes the category.',
    "Sheets are imported in this order: Brands, Categories, Products, Parts, Product parts, Webshop codes. A later sheet can use what an earlier one creates.",
    "",
  ];
  for (const kind of KINDS) {
    lines.push(["Sheet", "Column", "Notes"]);
    for (const column of kind.columns) {
      lines.push([kind.sheetName, column.label + (column.required ? " *" : ""), column.help]);
    }
    lines.push("");
  }
  for (const line of lines) {
    const row = help.addRow(Array.isArray(line) ? line : [line]);
    if (Array.isArray(line) && line[0] === "Sheet") row.font = { bold: true };
    if (line === "How to import") row.font = { bold: true, size: 14 };
  }

  for (const kind of KINDS) {
    const sheet = workbook.addWorksheet(kind.sheetName, { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.columns = kind.columns.map((column) => ({
      header: column.label,
      key: column.key,
      width: Math.max(14, column.label.length + 4),
      style: isTextColumn(column.key) ? { numFmt: "@" } : {},
    }));
    sheet.getRow(1).font = { bold: true };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

/** Šablon za uvoz sa stranice uređaja: jedan list sa listom delova, bez šifre artikla. */
export async function buildProductPartsTemplate(): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Service Portal";
  const kind = KINDS.find((k) => k.kind === "productParts")!;
  const columns = kind.columns.filter((c) => c.key !== "articleNumber");

  const sheet = workbook.addWorksheet(kind.sheetName, { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = columns.map((column) => ({
    header: column.label,
    key: column.key,
    width: Math.max(14, column.label.length + 4),
    style: isTextColumn(column.key) ? { numFmt: "@" } : {},
  }));
  sheet.getRow(1).font = { bold: true };

  const help = workbook.addWorksheet("Instructions");
  help.columns = [{ width: 22 }, { width: 100 }];
  help.addRow(["How to import"]).font = { bold: true, size: 14 };
  help.addRow(["Fill in the Product parts sheet and upload the file on the Spare parts tab of the device. All rows are added to that device."]);
  help.addRow(["A part that already exists (same part number) is linked to the device as it is; only OEM part number, OEM manufacturer, Part name EN, Part name SI and Compatible with are written to it when filled in. A new part is created when Part name RS is filled in, and it appears in the list of all spare parts."]);
  help.addRow(['Part name RS, EN, SI: the name of the part in Serbian, English and Slovenian. Where a translation is empty, the Serbian name is shown.']);
  help.addRow(['Compatible with: free text with the devices this part fits, also old machines that are not in the portal (e.g. "VTB 850, VTB 950, K-12"). Empty = keep the current text; "-" clears it.']);
  help.addRow(["Drawing: write the title of one of the device's drawings (Drawings tab) and the part is put on that drawing. A part on two drawings goes in two rows."]);
  help.addRow(['Webshop codes: columns "Code RS", "Code BA", "Code SI" link the part to the webshop of that country (set in Admin > Webshops). Add a column like "Code <webshop name>" for any other webshop.']);
  help.addRow([""]);
  help.addRow(["Column", "Notes"]).font = { bold: true };
  for (const column of columns) help.addRow([column.label + (column.required ? " *" : ""), column.help]);

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}
