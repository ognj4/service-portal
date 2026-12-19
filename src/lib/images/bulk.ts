// Bulk image upload: matching files to devices and parts by the code in the file name.
// "052345.jpg" is the first image of the device with item code 052345, "052345_2.jpg" the second, and so on.
// If no device has that code, we look for a part with that part number (a part has only one image).
// Pure functions (no database): the server loads candidates from the database, and the plan to show is built here.
import { MAX_IMAGE_BYTES } from "@/lib/storage/file-type";

export const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];

export type ImageFile = { name: string; sha256: string; size: number };

export type ProductTarget = { id: string; articleNumber: string; name: string; imageSha256: string[] };
export type PartTarget = { id: string; partNumber: string; name: string; imageSha256: string | null };

export type PlanRow = {
  fileName: string;
  sha256: string;
  size: number;
  /** ready: goes to upload; skip: skipped (not an error); error: can't be used (wrong file, no code). */
  status: "ready" | "skip" | "error";
  kind?: "product" | "part";
  targetId?: string;
  targetCode?: string;
  targetName?: string;
  /** Image number from the file name (no number = 1). */
  position: number;
  /** Message for the row: why it was skipped or failed, or a warning for a row that will be uploaded. */
  message?: string;
};

type Candidate = { code: string; position: number };

/** Name without extension, and the extension in lower case: "052345_2.JPG" → ["052345_2", "jpg"]. */
function splitName(name: string): [string, string] {
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return [name.trim(), ""];
  return [name.slice(0, dot).trim(), name.slice(dot + 1).toLowerCase()];
}

/**
 * Possible codes from the file name, in the order we check them. The whole name is always first
 * (a code can itself end in "-2"), then the code without the image number:
 * "052345_2", "052345-2", "052345 2" and "052345 (2)" are the second image of device 052345.
 */
export function codeCandidates(fileName: string): Candidate[] {
  const [base] = splitName(fileName);
  if (!base) return [];
  const candidates: Candidate[] = [{ code: base, position: 1 }];
  const match = base.match(/^(.+?)(?:\s*\((\d{1,2})\)|[\s_-]+(\d{1,2}))$/);
  if (match) {
    const position = Number(match[2] ?? match[3]);
    const code = match[1].trim();
    if (code && position >= 1) candidates.push({ code, position });
  }
  return candidates;
}

/** All codes to look up in the database for these files. */
export function lookupCodes(fileNames: string[]): string[] {
  return [...new Set(fileNames.flatMap((name) => codeCandidates(name).map((c) => c.code)))];
}

const key = (code: string) => code.trim().toLowerCase();

/** Check a file by name and size (the server checks the content on upload). */
export function fileProblem(file: { name: string; size: number }): string | null {
  const [, extension] = splitName(file.name);
  if (!IMAGE_EXTENSIONS.includes(extension)) return "Not a JPG, PNG or WebP image.";
  if (file.size === 0) return "The file is empty.";
  if (file.size > MAX_IMAGE_BYTES) return "Larger than 10 MB.";
  return null;
}

/**
 * Plan for all files: which file goes to which device or part, in what order, and what is skipped.
 * replace: the device's existing images will be replaced, so the same image isn't skipped.
 */
export function planImages(
  files: ImageFile[],
  catalog: { products: ProductTarget[]; parts: PartTarget[] },
  options: { replace: boolean },
): PlanRow[] {
  const products = new Map(catalog.products.map((p) => [key(p.articleNumber), p]));
  const parts = new Map(catalog.parts.map((p) => [key(p.partNumber), p]));

  const rows: PlanRow[] = files.map((file) => {
    const row: PlanRow = { fileName: file.name, sha256: file.sha256, size: file.size, status: "error", position: 1 };
    const problem = fileProblem(file);
    if (problem) return { ...row, message: problem };

    for (const candidate of codeCandidates(file.name)) {
      const product = products.get(key(candidate.code));
      const part = parts.get(key(candidate.code));
      if (product) {
        return {
          ...row,
          status: "ready",
          kind: "product",
          targetId: product.id,
          targetCode: product.articleNumber,
          targetName: product.name,
          position: candidate.position,
          message: part ? `Part ${part.partNumber} has the same code; the image goes to the product.` : undefined,
        };
      }
      if (part) {
        return {
          ...row,
          status: "ready",
          kind: "part",
          targetId: part.id,
          targetCode: part.partNumber,
          targetName: part.name,
          position: candidate.position,
        };
      }
    }
    const codes = codeCandidates(file.name).map((c) => c.code);
    return { ...row, message: `No product or part with code ${codes.join(" or ")}.` };
  });

  // The same file twice in this upload: the second one is skipped.
  const firstBySha = new Map<string, string>();
  for (const row of rows) {
    if (row.status !== "ready") continue;
    const first = firstBySha.get(row.sha256);
    if (first) Object.assign(row, { status: "skip", message: `Same file as ${first}.` });
    else firstBySha.set(row.sha256, row.fileName);
  }

  // Devices: skip images the device already has; warn when two files have the same number.
  const productsById = new Map(catalog.products.map((p) => [p.id, p]));
  for (const [targetId, group] of groupByTarget(rows, "product")) {
    const product = productsById.get(targetId)!;
    for (const row of group) {
      if (!options.replace && product.imageSha256.includes(row.sha256)) {
        Object.assign(row, { status: "skip", message: "This product already has the same image." });
      }
    }
    const ready = group.filter((r) => r.status === "ready");
    const positions = new Map<number, number>();
    for (const row of ready) positions.set(row.position, (positions.get(row.position) ?? 0) + 1);
    for (const row of ready) {
      if ((positions.get(row.position) ?? 0) > 1 && !row.message) {
        row.message = `More files are image ${row.position}; they are ordered by file name.`;
      }
    }
  }

  // Parts: only one image. The file with the lowest number is used, the rest are skipped.
  const partsById = new Map(catalog.parts.map((p) => [p.id, p]));
  for (const [targetId, group] of groupByTarget(rows, "part")) {
    const part = partsById.get(targetId)!;
    const [chosen, ...rest] = group.filter((r) => r.status === "ready");
    if (!chosen) continue;
    for (const row of rest) Object.assign(row, { status: "skip", message: `A part has only one image; ${chosen.fileName} is used.` });
    if (part.imageSha256 === chosen.sha256) Object.assign(chosen, { status: "skip", message: "This part already has the same image." });
    else if (part.imageSha256) chosen.message = "Replaces the current image of this part.";
  }

  return rows;
}

/** Rows by device or part, each group sorted by number and then file name. */
export function groupByTarget(rows: PlanRow[], kind: "product" | "part"): Map<string, PlanRow[]> {
  const groups = new Map<string, PlanRow[]>();
  for (const row of rows) {
    if (row.kind !== kind || !row.targetId) continue;
    const group = groups.get(row.targetId) ?? [];
    group.push(row);
    groups.set(row.targetId, group);
  }
  for (const group of groups.values()) group.sort(byPosition);
  return groups;
}

export function byPosition(a: PlanRow, b: PlanRow): number {
  return a.position - b.position || a.fileName.localeCompare(b.fileName, undefined, { numeric: true });
}

/** Short plan summary shown above the table. */
export function summarize(rows: PlanRow[]) {
  const ready = rows.filter((r) => r.status === "ready");
  return {
    ready: ready.length,
    products: new Set(ready.filter((r) => r.kind === "product").map((r) => r.targetId)).size,
    parts: new Set(ready.filter((r) => r.kind === "part").map((r) => r.targetId)).size,
    skipped: rows.filter((r) => r.status === "skip").length,
    errors: rows.filter((r) => r.status === "error").length,
  };
}
