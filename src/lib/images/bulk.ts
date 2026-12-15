// Masovni upload slika: uparivanje fajlova sa uređajima i delovima po šifri iz naziva fajla.
// "052345.jpg" je prva slika uređaja sa šifrom artikla 052345, "052345_2.jpg" druga, i tako dalje.
// Ako nema uređaja sa tom šifrom, traži se deo sa tom šifrom dela (deo ima samo jednu sliku).
// Čiste funkcije (bez baze): server iz baze učita kandidate, a ovde se pravi plan za prikaz.
import { MAX_IMAGE_BYTES } from "@/lib/storage/file-type";

export const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];

export type ImageFile = { name: string; sha256: string; size: number };

export type ProductTarget = { id: string; articleNumber: string; name: string; imageSha256: string[] };
export type PartTarget = { id: string; partNumber: string; name: string; imageSha256: string | null };

export type PlanRow = {
  fileName: string;
  sha256: string;
  size: number;
  /** ready: ide u upload; skip: preskače se (nije greška); error: ne može (pogrešan fajl, nema šifre). */
  status: "ready" | "skip" | "error";
  kind?: "product" | "part";
  targetId?: string;
  targetCode?: string;
  targetName?: string;
  /** Redni broj slike iz naziva fajla (bez broja = 1). */
  position: number;
  /** Poruka uz red: zašto je preskočen ili greška, ili upozorenje za red koji ide u upload. */
  message?: string;
};

type Candidate = { code: string; position: number };

/** Ime bez nastavka i nastavak malim slovima: "052345_2.JPG" → ["052345_2", "jpg"]. */
function splitName(name: string): [string, string] {
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return [name.trim(), ""];
  return [name.slice(0, dot).trim(), name.slice(dot + 1).toLowerCase()];
}

/**
 * Moguće šifre iz naziva fajla, redom kojim ih proveravamo. Ceo naziv je uvek prvi
 * (šifra može i sama da se završava na "-2"), pa onda šifra bez rednog broja:
 * "052345_2", "052345-2", "052345 2" i "052345 (2)" su druga slika uređaja 052345.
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

/** Sve šifre koje treba potražiti u bazi za ove fajlove. */
export function lookupCodes(fileNames: string[]): string[] {
  return [...new Set(fileNames.flatMap((name) => codeCandidates(name).map((c) => c.code)))];
}

const key = (code: string) => code.trim().toLowerCase();

/** Provera fajla po nazivu i veličini (sadržaj server proverava pri uploadu). */
export function fileProblem(file: { name: string; size: number }): string | null {
  const [, extension] = splitName(file.name);
  if (!IMAGE_EXTENSIONS.includes(extension)) return "Not a JPG, PNG or WebP image.";
  if (file.size === 0) return "The file is empty.";
  if (file.size > MAX_IMAGE_BYTES) return "Larger than 10 MB.";
  return null;
}

/**
 * Plan za sve fajlove: koji fajl ide na koji uređaj ili deo, kojim redom, i šta se preskače.
 * replace: postojeće slike uređaja biće zamenjene, pa se ista slika ne preskače.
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

  // Isti fajl dva puta u ovom uploadu: drugi se preskače.
  const firstBySha = new Map<string, string>();
  for (const row of rows) {
    if (row.status !== "ready") continue;
    const first = firstBySha.get(row.sha256);
    if (first) Object.assign(row, { status: "skip", message: `Same file as ${first}.` });
    else firstBySha.set(row.sha256, row.fileName);
  }

  // Uređaji: preskačemo slike koje uređaj već ima; upozorenje kad dva fajla imaju isti redni broj.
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

  // Delovi: samo jedna slika. Uzima se fajl sa najmanjim rednim brojem, ostali se preskaču.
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

/** Redovi po uređaju ili delu, svaka grupa poređana po rednom broju pa po nazivu fajla. */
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

/** Kratak pregled plana za prikaz iznad tabele. */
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
