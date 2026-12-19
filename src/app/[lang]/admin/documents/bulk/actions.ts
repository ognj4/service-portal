"use server";
// Server Actions for bulk document upload: suggested data, checks and uploading files one by one.
// Each file is a separate request (files are up to 50 MB); the server checks every row again before saving.
import { createHash } from "node:crypto";
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import {
  applyMapping,
  checkRow,
  duplicateFiles,
  parseLanguages,
  parseMapping,
  parseProductRefs,
  suggestRow,
  type BulkRow,
  type CatalogProduct,
  type CheckContext,
  type MappingRow,
  type RowCheck,
} from "@/lib/documents/bulk";
import { ImportFileError, readImportFile } from "@/lib/import/read-file";
import { checkDocument } from "@/lib/storage/file-type";
import { storeDocument } from "@/lib/storage/files";

const MAX_FILES = 500;

const productSelect = {
  id: true,
  articleNumber: true,
  modelDesignation: true,
  name: true,
  revisions: { select: { id: true, label: true }, orderBy: { sortOrder: "asc" } },
} as const;

async function checkContext(rows: BulkRow[]): Promise<CheckContext> {
  const articleNumbers = [...new Set(rows.flatMap((r) => parseProductRefs(r.products).map((p) => p.articleNumber)))];
  const [types, products, files] = await Promise.all([
    db.documentType.findMany({ select: { id: true } }),
    db.productModel.findMany({ where: { articleNumber: { in: articleNumbers } }, select: productSelect }),
    db.storedFile.findMany({
      where: { sha256: { in: rows.map((r) => r.sha256) }, documentVersions: { some: {} } },
      select: { sha256: true, documentVersions: { select: { document: { select: { title: true } } }, take: 1 } },
    }),
  ]);
  return {
    typeIds: new Set(types.map((t) => t.id)),
    productsByArticle: new Map(products.map((p) => [p.articleNumber, p])),
    existingFiles: new Map(files.map((f) => [f.sha256, f.documentVersions[0]?.document.title ?? ""])),
  };
}

/** Suggestion for each file (from the file name), filled in from the table if one was sent. */
export async function prepareBulk(formData: FormData): Promise<{ rows?: BulkRow[]; issues?: string[]; error?: string }> {
  await requireAdmin();
  let files: { name: string; sha256: string }[];
  try {
    files = JSON.parse(String(formData.get("files") ?? "[]"));
  } catch {
    return { error: "Choose the files again." };
  }
  if (files.length === 0) return { error: "Choose PDF or Word files." };
  if (files.length > MAX_FILES) return { error: `Choose at most ${MAX_FILES} files at once.` };

  let mapping: Map<string, MappingRow> = new Map();
  const issues: string[] = [];
  const table = formData.get("table");
  if (table instanceof File && table.size > 0) {
    try {
      const sheets = await readImportFile(table.name, new Uint8Array(await table.arrayBuffer()));
      const parsed = parseMapping(sheets.find((s) => s.rows.length > 0)?.rows ?? []);
      mapping = parsed.byFile;
      issues.push(...parsed.issues);
    } catch (error) {
      if (error instanceof ImportFileError) return { error: error.message };
      throw error;
    }
  }

  const [products, types] = await Promise.all([
    db.productModel.findMany({ select: productSelect }) as Promise<CatalogProduct[]>,
    db.documentType.findMany({ select: { id: true, name: true } }),
  ]);
  const rows = files.map((file) => {
    const result = applyMapping(suggestRow(file, products, types), mapping.get(file.name.toLowerCase()), types);
    if (result.issue) issues.push(result.issue);
    return result.row;
  });
  const names = new Set(files.map((f) => f.name.toLowerCase()));
  for (const entry of mapping.values()) {
    if (!names.has(entry.fileName!.toLowerCase())) issues.push(`Row ${entry.row}: file ${entry.fileName} was not selected.`);
  }
  return { rows, issues };
}

/** Checks all rows before upload. */
export async function checkBulk(rows: BulkRow[]): Promise<RowCheck[]> {
  await requireAdmin();
  const ctx = await checkContext(rows);
  const duplicates = duplicateFiles(rows);
  return rows.map((row) => {
    const check = checkRow(row, ctx);
    const same = duplicates.get(row.fileName);
    if (same) check.errors.push(`Same file as ${same}. Leave one of them out.`);
    return check;
  });
}

/** Uploads one file: a document (draft) with its first version and device links. */
export async function uploadBulkDocument(formData: FormData): Promise<{ documentId?: string; error?: string }> {
  const actor = await requireAdmin();
  const file = formData.get("file");
  let row: BulkRow;
  try {
    row = JSON.parse(String(formData.get("row") ?? ""));
  } catch {
    return { error: "Missing data." };
  }
  if (!(file instanceof File)) return { error: "Missing file." };
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const fileError = checkDocument(file.name, file.size, head);
  if (fileError) return { error: fileError };
  const sha256 = createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex");

  const ctx = await checkContext([{ ...row, sha256 }]);
  const check = checkRow({ ...row, sha256 }, ctx);
  if (check.errors.length) return { error: check.errors.join(" ") };

  const links = new Map<string, { productModelId: string; productRevisionId: string | null }>();
  for (const ref of parseProductRefs(row.products)) {
    const product = ctx.productsByArticle.get(ref.articleNumber)!;
    const revision = ref.revisionLabel ? product.revisions.find((r) => r.label.toLowerCase() === ref.revisionLabel!.toLowerCase()) : null;
    links.set(`${product.id}:${revision?.id ?? ""}`, { productModelId: product.id, productRevisionId: revision?.id ?? null });
  }

  const stored = await storeDocument(file, actor.id);
  const document = await db.document.create({
    data: {
      title: row.title.trim(),
      typeId: row.typeId,
      description: row.description.trim() || null,
      market: row.market.trim() || null,
      languages: parseLanguages(row.languages).codes,
      publishStatus: "DRAFT",
      createdById: actor.id,
      updatedById: actor.id,
      versions: {
        create: {
          versionLabel: row.versionLabel.trim(),
          issueDate: row.issueDate ? new Date(`${row.issueDate}T00:00:00Z`) : null,
          fileId: stored.id,
          uploadedById: actor.id,
        },
      },
      links: { create: [...links.values()] },
    },
    select: { id: true, title: true },
  });
  await writeAudit({
    action: "CREATE",
    entityType: "Document",
    entityId: document.id,
    actorId: actor.id,
    after: { title: document.title, typeId: row.typeId, file: stored.originalName, bulk: true, links: [...links.values()] },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/documents");
  for (const link of links.values()) revalidatePath(`/admin/products/${link.productModelId}`);
  return { documentId: document.id };
}
