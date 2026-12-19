"use server";
// Server Actions for device drawings (SVG only): new drawing, edit (title, revision, new SVG)
// and delete. The SVG is cleaned before saving. PDF drawings go to documents (type Exploded view).
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { DRAWING_FIELDS, DrawingSchema } from "@/lib/drawings/drawings";
import { MAX_SVG_BYTES, cleanSvg } from "@/lib/drawings/svg";
import { releaseFile, storeDrawingSvg } from "@/lib/storage/files";

type SvgUpload = { file: File; clean: string; positions: string[] };

/** SVG from the form, cleaned. null if no file was chosen. */
async function readSvg(formData: FormData): Promise<SvgUpload | null | { error: string }> {
  const svg = formData.get("svg");
  if (!(svg instanceof File) || svg.size === 0) return null;
  if (svg.size > MAX_SVG_BYTES) return { error: `${svg.name} is larger than 20 MB.` };
  const clean = cleanSvg(await svg.text());
  if (!clean) return { error: `${svg.name} is not an SVG drawing. PDF drawings go to Documents as Exploded view.` };
  return { file: svg, clean: clean.svg, positions: clean.positions };
}

async function checkRevision(productId: string, revisionId: string | null): Promise<boolean> {
  if (!revisionId) return true;
  return !!(await db.productRevision.findFirst({ where: { id: revisionId, productModelId: productId }, select: { id: true } }));
}

function revalidate(productId: string) {
  revalidatePath(`/admin/products/${productId}`);
}

export async function createDrawing(productId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const values = formValues(formData, DRAWING_FIELDS);
  const parsed = DrawingSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const product = await db.productModel.findUnique({
    where: { id: productId },
    select: { id: true, _count: { select: { drawings: true } } },
  });
  if (!product) return { message: "This product no longer exists.", values };
  if (!(await checkRevision(productId, parsed.data.revisionId))) return { errors: { revisionId: ["Select a revision of this product."] }, values };

  const svg = await readSvg(formData);
  if (!svg) return { errors: { svg: ["Choose an SVG file."] }, values };
  if ("error" in svg) return { errors: { svg: [svg.error] }, values };

  // While there was one drawing, all parts were on it. When we add a second one, we write that down,
  // so the parts don't "disappear" from the first drawing.
  if (product._count.drawings === 1) {
    const first = await db.drawing.findFirst({ where: { productModelId: productId }, select: { id: true } });
    if (first) await db.productPart.updateMany({ where: { productModelId: productId, drawingId: null }, data: { drawingId: first.id } });
  }

  const stored = await storeDrawingSvg(svg.file, svg.clean, actor.id);
  const drawing = await db.drawing.create({
    data: {
      title: parsed.data.title,
      titleEn: parsed.data.titleEn,
      titleSl: parsed.data.titleSl,
      productModelId: productId,
      productRevisionId: parsed.data.revisionId,
      svgFileId: stored.id,
      svgPositions: svg.positions,
      sortOrder: product._count.drawings,
    },
  });
  await writeAudit({
    action: "CREATE",
    entityType: "Drawing",
    entityId: drawing.id,
    actorId: actor.id,
    after: { productModelId: productId, title: drawing.title },
    ipAddress: await clientIp(),
  });
  revalidate(productId);
  return { success: true, message: `Drawing ${drawing.title} added.` };
}

export async function updateDrawing(drawingId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const values = formValues(formData, DRAWING_FIELDS);
  const parsed = DrawingSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const before = await db.drawing.findUnique({ where: { id: drawingId } });
  if (!before) return { message: "This drawing no longer exists.", values };
  if (!(await checkRevision(before.productModelId, parsed.data.revisionId))) return { errors: { revisionId: ["Select a revision of this product."] }, values };

  const svg = await readSvg(formData);
  if (svg && "error" in svg) return { errors: { svg: [svg.error] }, values };
  const stored = svg ? await storeDrawingSvg(svg.file, svg.clean, actor.id) : null;

  await db.drawing.update({
    where: { id: drawingId },
    data: {
      title: parsed.data.title,
      titleEn: parsed.data.titleEn,
      titleSl: parsed.data.titleSl,
      productRevisionId: parsed.data.revisionId,
      ...(stored && svg ? { svgFileId: stored.id, svgPositions: svg.positions } : {}),
    },
  });
  // We delete the old file only after the new one is saved.
  if (stored && before.svgFileId !== stored.id) await releaseFile(before.svgFileId);

  await writeAudit({
    action: "UPDATE",
    entityType: "Drawing",
    entityId: drawingId,
    actorId: actor.id,
    before: { title: before.title, productRevisionId: before.productRevisionId },
    after: { title: parsed.data.title, productRevisionId: parsed.data.revisionId, newSvg: !!stored },
    ipAddress: await clientIp(),
  });
  revalidate(before.productModelId);
  return { success: true, message: "Saved.", values };
}

export async function deleteDrawing(drawingId: string): Promise<void> {
  const actor = await requireAdmin();
  const drawing = await db.drawing.findUnique({ where: { id: drawingId } });
  if (!drawing) return;
  // The parts stay in the table, they are just no longer linked to this drawing.
  await db.drawing.delete({ where: { id: drawingId } });
  await releaseFile(drawing.svgFileId);
  await writeAudit({
    action: "DELETE",
    entityType: "Drawing",
    entityId: drawingId,
    actorId: actor.id,
    before: { productModelId: drawing.productModelId, title: drawing.title },
    ipAddress: await clientIp(),
  });
  revalidate(drawing.productModelId);
}
