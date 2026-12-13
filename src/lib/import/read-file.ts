// Čitanje fajla za uvoz (Excel .xlsx ili CSV) u listove sa redovima teksta.
import "server-only";
import ExcelJS from "exceljs";
import { decodeText, parseCsv } from "./csv";
import type { Sheet } from "./plan";

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 50_000;

/** Vrednost ćelije kao tekst. Brojevi bez formata (0012 ostaje samo ako je ćelija tekst). */
function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isInteger(value) ? value.toFixed(0) : String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if ("richText" in value) return value.richText.map((t) => t.text).join("");
  if ("formula" in value || "sharedFormula" in value) return cellText((value as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue);
  if ("text" in value) return String(value.text);
  if ("error" in value) return "";
  return String(value);
}

export async function readImportFile(name: string, bytes: Uint8Array): Promise<Sheet[]> {
  const lower = name.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    const base = name.replace(/\.[^.]+$/, "");
    return [{ name: base, rows: parseCsv(decodeText(bytes)).map((cells, i) => ({ row: i + 1, cells })) }];
  }
  if (!lower.endsWith(".xlsx")) {
    throw new ImportFileError("Use an Excel .xlsx file or a CSV file. Old .xls files: open them in Excel and save as .xlsx.");
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
  } catch {
    throw new ImportFileError("The file could not be read as an Excel workbook.");
  }
  return workbook.worksheets
    .filter((ws) => ws.state === "visible")
    .map((ws) => {
      const rows: Sheet["rows"] = [];
      ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        const values = row.values as ExcelJS.CellValue[]; // indeks 1 = kolona A
        const cells: string[] = [];
        for (let i = 1; i < values.length; i++) cells.push(cellText(values[i]).trim());
        rows.push({ row: rowNumber, cells });
      });
      return { name: ws.name, rows };
    });
}

/** Greška koju korisnik treba da vidi (pogrešan ili prevelik fajl). */
export class ImportFileError extends Error {}
