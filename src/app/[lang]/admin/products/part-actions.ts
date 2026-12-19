"use server";
// Server Actions for a device's spare parts table: add a row (the part is created if it
// doesn't exist), edit a row, copy a row, remove, and save/remove several rows at once.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { partSlugs } from "@/lib/catalog/link-lookup";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import {
  NEW_PRODUCT_PART_FIELDS,
  NewProductPartSchema,
  PRODUCT_PART_ROW_FIELDS,
  ProductPartRowSchema,
} from "@/lib/parts/parts";
import { textEquals } from "@/lib/search-text";

/** The revision must belong to the same device (or be empty = all revisions). */
async function checkRevision(productId: string, revisionId: string | null): Promise<boolean> {
  if (!revisionId) return true;
  return !!(await db.productRevision.findFirst({ where: { id: revisionId, productModelId: productId }, select: { id: true } }));
}

/** The drawing must belong to the same device (or be empty). */
async function checkDrawing(productId: string, drawingId: string | null): Promise<boolean> {
  if (!drawingId) return true;
  return !!(await db.drawing.findFirst({ where: { id: drawingId, productModelId: productId }, select: { id: true } }));
}

export async function addProductPart(productId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const values = formValues(formData, NEW_PRODUCT_PART_FIELDS);
  const parsed = NewProductPartSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const { partNumber, name, revisionId, ...row } = parsed.data;

  const product = await db.productModel.findUnique({
    where: { id: productId },
    select: { id: true, _count: { select: { parts: true } } },
  });
  if (!product) return { message: "This product no longer exists.", values };
  if (!(await checkRevision(productId, revisionId))) return { errors: { revisionId: ["Select a revision of this product."] }, values };
  if (!(await checkDrawing(productId, row.drawingId))) return { errors: { drawingId: ["Select a drawing of this product."] }, values };

  // Existing part by number; if there is none, we create it right away (a name is needed).
  let part = await db.sparePart.findFirst({
    where: { partNumber: textEquals(partNumber) },
    select: { id: true, partNumber: true, name: true },
  });
  let created = false;
  if (!part) {
    if (!name) return { errors: { name: [`${partNumber} is a new part. Enter its name.`] }, values };
    part = await db.sparePart.create({
      data: { partNumber, name, slug: (await partSlugs(db, [partNumber]))[0], createdById: actor.id, updatedById: actor.id },
      select: { id: true, partNumber: true, name: true },
    });
    created = true;
    await writeAudit({
      action: "CREATE",
      entityType: "SparePart",
      entityId: part.id,
      actorId: actor.id,
      after: { partNumber: part.partNumber, name: part.name },
      ipAddress: await clientIp(),
    });
  }

  const productPart = await db.productPart.create({
    data: {
      ...row,
      productModelId: productId,
      productRevisionId: revisionId,
      partId: part.id,
      sortOrder: product._count.parts,
    },
  });
  await writeAudit({
    action: "CREATE",
    entityType: "ProductPart",
    entityId: productPart.id,
    actorId: actor.id,
    after: { productModelId: productId, partNumber: part.partNumber, position: row.position, quantity: row.quantity },
    ipAddress: await clientIp(),
  });
  revalidatePath(`/admin/products/${productId}`);
  return {
    success: true,
    message: created ? `New part ${part.partNumber} created and added.` : `${part.partNumber} ${part.name} added.`,
  };
}

export async function updateProductPart(rowId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const values = formValues(formData, PRODUCT_PART_ROW_FIELDS);
  const parsed = ProductPartRowSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const { revisionId, ...row } = parsed.data;

  const before = await db.productPart.findUnique({ where: { id: rowId } });
  if (!before) return { message: "This row no longer exists.", values };
  if (!(await checkRevision(before.productModelId, revisionId))) return { errors: { revisionId: ["Select a revision of this product."] }, values };
  if (!(await checkDrawing(before.productModelId, row.drawingId))) return { errors: { drawingId: ["Select a drawing of this product."] }, values };

  await db.productPart.update({ where: { id: rowId }, data: { ...row, productRevisionId: revisionId } });
  await writeAudit({
    action: "UPDATE",
    entityType: "ProductPart",
    entityId: rowId,
    actorId: actor.id,
    before: { position: before.position, quantity: before.quantity, productRevisionId: before.productRevisionId, drawingId: before.drawingId, notes: before.notes },
    after: { ...row, productRevisionId: revisionId },
    ipAddress: await clientIp(),
  });
  revalidatePath(`/admin/products/${before.productModelId}`);
  return { success: true, message: "Saved.", values };
}

export async function removeProductPart(rowId: string): Promise<void> {
  const actor = await requireAdmin();
  const row = await db.productPart.findUnique({ where: { id: rowId } });
  if (!row) return;
  await db.productPart.delete({ where: { id: rowId } });
  await writeAudit({
    action: "DELETE",
    entityType: "ProductPart",
    entityId: rowId,
    actorId: actor.id,
    before: { productModelId: row.productModelId, partId: row.partId, position: row.position, quantity: row.quantity },
    ipAddress: await clientIp(),
  });
  revalidatePath(`/admin/products/${row.productModelId}`);
}

/** Copy of a row (same part, position, quantity, revision, drawing, note), e.g. for another drawing. */
export async function duplicateProductPart(rowId: string): Promise<void> {
  const actor = await requireAdmin();
  const row = await db.productPart.findUnique({ where: { id: rowId } });
  if (!row) return;
  const count = await db.productPart.count({ where: { productModelId: row.productModelId } });
  const copy = await db.productPart.create({
    data: {
      productModelId: row.productModelId,
      partId: row.partId,
      position: row.position,
      quantity: row.quantity,
      notes: row.notes,
      productRevisionId: row.productRevisionId,
      drawingId: row.drawingId,
      sortOrder: count,
    },
  });
  await writeAudit({
    action: "CREATE",
    entityType: "ProductPart",
    entityId: copy.id,
    actorId: actor.id,
    after: { productModelId: row.productModelId, partId: row.partId, position: row.position, quantity: row.quantity, copiedFrom: rowId },
    ipAddress: await clientIp(),
  });
  revalidatePath(`/admin/products/${row.productModelId}`);
}

export type BulkPartRowsResult = { saved: number; failed: { rowId: string; error: string }[] };

/** Saves several rows at once. Each row is checked on its own; bad rows are skipped and returned as errors. */
export async function saveProductParts(
  productId: string,
  rows: { rowId: string; values: Record<string, string> }[],
): Promise<BulkPartRowsResult> {
  const actor = await requireAdmin();
  const ip = await clientIp();
  const existing = await db.productPart.findMany({
    where: { productModelId: productId, id: { in: rows.map((r) => r.rowId) } },
  });
  const byId = new Map(existing.map((r) => [r.id, r]));
  const [revisions, drawings] = await Promise.all([
    db.productRevision.findMany({ where: { productModelId: productId }, select: { id: true } }),
    db.drawing.findMany({ where: { productModelId: productId }, select: { id: true } }),
  ]);
  const revisionIds = new Set(revisions.map((r) => r.id));
  const drawingIds = new Set(drawings.map((d) => d.id));

  const result: BulkPartRowsResult = { saved: 0, failed: [] };
  for (const { rowId, values } of rows) {
    const before = byId.get(rowId);
    if (!before) {
      result.failed.push({ rowId, error: "This row no longer exists." });
      continue;
    }
    const parsed = ProductPartRowSchema.safeParse(values);
    if (!parsed.success) {
      result.failed.push({ rowId, error: parsed.error.issues[0]?.message ?? "Check the entered values." });
      continue;
    }
    const { revisionId, ...row } = parsed.data;
    if (revisionId && !revisionIds.has(revisionId)) {
      result.failed.push({ rowId, error: "Select a revision of this product." });
      continue;
    }
    if (row.drawingId && !drawingIds.has(row.drawingId)) {
      result.failed.push({ rowId, error: "Select a drawing of this product." });
      continue;
    }
    await db.productPart.update({ where: { id: rowId }, data: { ...row, productRevisionId: revisionId } });
    await writeAudit({
      action: "UPDATE",
      entityType: "ProductPart",
      entityId: rowId,
      actorId: actor.id,
      before: { position: before.position, quantity: before.quantity, productRevisionId: before.productRevisionId, drawingId: before.drawingId, notes: before.notes },
      after: { ...row, productRevisionId: revisionId },
      ipAddress: ip,
    });
    result.saved++;
  }
  revalidatePath(`/admin/products/${productId}`);
  return result;
}

/** Removes several rows at once (only from this device; the parts stay in the catalog). */
export async function removeProductParts(productId: string, rowIds: string[]): Promise<number> {
  const actor = await requireAdmin();
  const rows = await db.productPart.findMany({ where: { productModelId: productId, id: { in: rowIds } } });
  if (rows.length === 0) return 0;
  await db.productPart.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  const ip = await clientIp();
  for (const row of rows) {
    await writeAudit({
      action: "DELETE",
      entityType: "ProductPart",
      entityId: row.id,
      actorId: actor.id,
      before: { productModelId: row.productModelId, partId: row.partId, position: row.position, quantity: row.quantity },
      ipAddress: ip,
    });
  }
  revalidatePath(`/admin/products/${productId}`);
  return rows.length;
}
