// Columns and rows of the Excel export. The sheets and column names are the same as in the import template,
// so an exported file can be edited and imported back.
// Pure functions, no database.
import { KIND_BY_NAME, WEBSHOP_COUNTRIES, WEBSHOP_KEY, type ImportKind } from "@/lib/import/columns";
import { comparePositions } from "@/lib/parts/parts";

export type ExportColumn = { key: string; label: string };

export type ExportWebshop = { id: string; name: string; status: "ACTIVE" | "ARCHIVED"; countryCodes: string[] };

/** One code column per active webshop. The key holds the webshop ID. */
export type WebshopColumn = ExportColumn & { webshopId: string };

/**
 * "Code RS" when the webshop is the only one for that country, otherwise "Code <webshop name>".
 * Archived webshops get no column, but they count here because the import looks at them too.
 */
export function webshopColumns(webshops: ExportWebshop[]): WebshopColumn[] {
  return webshops
    .filter((shop) => shop.status === "ACTIVE")
    .map((shop) => {
      const country = WEBSHOP_COUNTRIES.find(
        (code) => shop.countryCodes.includes(code) && webshops.filter((w) => w.countryCodes.includes(code)).length === 1,
      );
      return { key: `${WEBSHOP_KEY}${shop.id}`, label: `Code ${country ?? shop.name}`, webshopId: shop.id };
    });
}

/** Columns of a sheet as in the import template, with the portal's own webshops instead of the fixed country columns. */
export function exportColumns(kind: ImportKind, webshops: WebshopColumn[]): ExportColumn[] {
  const columns: ExportColumn[] = [];
  for (const { key, label } of KIND_BY_NAME[kind].columns) {
    if (key.startsWith(WEBSHOP_KEY)) continue;
    columns.push({ key, label });
    // Only for reading: the import recognizes the product by its article number and skips this column.
    if (kind === "productParts" && key === "articleNumber") columns.push({ key: "productName", label: "Product name" });
  }
  const hasCodes = KIND_BY_NAME[kind].columns.some((c) => c.key.startsWith(WEBSHOP_KEY));
  return hasCodes ? [...columns, ...webshops] : columns;
}

/** Webshop codes of a part as cells. */
export function webshopCells(links: { webshopId: string; articleCode: string }[]): Record<string, string> {
  return Object.fromEntries(links.map((link) => [`${WEBSHOP_KEY}${link.webshopId}`, link.articleCode]));
}

/** Same order as in the admin panel: by position, rows without a position last. */
export function sortByPosition<R extends { position: string | null }>(rows: R[]): R[] {
  return [...rows].sort((a, b) =>
    a.position && b.position ? comparePositions(a.position, b.position) : Number(!a.position) - Number(!b.position),
  );
}
