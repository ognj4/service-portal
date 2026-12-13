"use server";
// Server Actions za crteže uređaja: novi crtež, izmena (naziv, revizija, novi PDF/SVG),
// uklanjanje jednog fajla i brisanje crteža. SVG se čisti pre čuvanja.
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { DRAWING_FIELDS, DrawingSchema } from "@/lib/drawings/drawings";
import { MAX_SVG_BYTES, sanitizeSvg, svgPositions } from "@/lib/drawings/svg";
import { checkDocument, detectDocumentType } from "@/lib/storage/file-type";
import { releaseDrawingFiles, releaseFile, storeDrawingPdf, storeDrawingSvg } from "@/lib/storage/files";

type Upload = { pdf?: File; svg?: { file: File; clean: string; positions: string[] } };

/** PDF i SVG iz forme (oba nisu obavezna), provereni po sadržaju. */
async function readDrawingFiles(formData: FormData): Promise<Upload | { errors: Record<string, string[]> }> {
  const result: Upload = {};
  const pdf = formData.get("pdf");
  if (pdf instanceof File && pdf.size > 0) {
    const head = new Uint8Array(await pdf.slice(0, 8).arrayBuffer());
    const error = checkDocument(pdf.name, pdf.size, head) ?? (detectDocumentType(head, pdf.name)?.extension !== "pdf" ? `${pdf.name} is not a PDF.` : null);
    if (error) return { errors: { pdf: [error] } };
    result.pdf = pdf;
  }
  const svg = formData.get("svg");
  if (svg instanceof File && svg.size > 0) {
    if (svg.size > MAX_SVG_BYTES) return { errors: { svg: [`${svg.name} is larger than 20 MB.`] } };
    const clean = sanitizeSvg(await svg.text());
    if (!clean) return { errors: { svg: [`${svg.name} is not an SVG drawing.`] } };
    result.svg = { file: svg, clean, positions: svgPositions(clean) };
  }
  return result;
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

  const files = await readDrawingFiles(formData);
  if ("errors" in files) return { errors: files.errors, values };
  if (!files.pdf && !files.svg) return { errors: { pdf: ["Choose a PDF, an SVG or both."] }, values };

  // Dok je crtež bio jedan, svi delovi su bili na njemu. Kad dodajemo drugi, to i zapisujemo,
  // da delovi ne "nestanu" sa prvog crteža.
  if (product._count.drawings === 1) {
    const first = await db.drawing.findFirst({ where: { productModelId: productId }, select: { id: true } });
    if (first) await db.productPart.updateMany({ where: { productModelId: productId, drawingId: null }, data: { drawingId: first.id } });
  }

  const [pdf, svg] = await Promise.all([
    files.pdf ? storeDrawingPdf(files.pdf, actor.id) : null,
    files.svg ? storeDrawingSvg(files.svg.file, files.svg.clean, actor.id) : null,
  ]);
  const drawing = await db.drawing.create({
    data: {
      title: parsed.data.title,
      productModelId: productId,
      productRevisionId: parsed.data.revisionId,
      pdfFileId: pdf?.id ?? null,
      svgFileId: svg?.id ?? null,
      svgPositions: files.svg?.positions ?? [],
      sortOrder: product._count.drawings,
    },
  });
  await writeAudit({
    action: "CREATE",
    entityType: "Drawing",
    entityId: drawing.id,
    actorId: actor.id,
    after: { productModelId: productId, title: drawing.title, pdf: !!pdf, svg: !!svg },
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

  const files = await readDrawingFiles(formData);
  if ("errors" in files) return { errors: files.errors, values };
  const [pdf, svg] = await Promise.all([
    files.pdf ? storeDrawingPdf(files.pdf, actor.id) : null,
    files.svg ? storeDrawingSvg(files.svg.file, files.svg.clean, actor.id) : null,
  ]);

  await db.drawing.update({
    where: { id: drawingId },
    data: {
      title: parsed.data.title,
      productRevisionId: parsed.data.revisionId,
      ...(pdf ? { pdfFileId: pdf.id } : {}),
      ...(svg && files.svg ? { svgFileId: svg.id, svgPositions: files.svg.positions } : {}),
    },
  });
  // Stari fajl brišemo tek kad je novi sačuvan.
  if (pdf && before.pdfFileId && before.pdfFileId !== pdf.id) await releaseFile(before.pdfFileId);
  if (svg && before.svgFileId && before.svgFileId !== svg.id) await releaseFile(before.svgFileId);

  await writeAudit({
    action: "UPDATE",
    entityType: "Drawing",
    entityId: drawingId,
    actorId: actor.id,
    before: { title: before.title, productRevisionId: before.productRevisionId },
    after: { title: parsed.data.title, productRevisionId: parsed.data.revisionId, newPdf: !!pdf, newSvg: !!svg },
    ipAddress: await clientIp(),
  });
  revalidate(before.productModelId);
  return { success: true, message: "Saved.", values };
}

/** Uklanja PDF ili SVG sa crteža. Poslednji fajl ne može da se ukloni: tada se briše ceo crtež. */
export async function removeDrawingFile(drawingId: string, kind: "pdf" | "svg"): Promise<void> {
  const actor = await requireAdmin();
  const drawing = await db.drawing.findUnique({ where: { id: drawingId } });
  if (!drawing) return;
  const fileId = kind === "pdf" ? drawing.pdfFileId : drawing.svgFileId;
  const other = kind === "pdf" ? drawing.svgFileId : drawing.pdfFileId;
  if (!fileId || !other) return;

  await db.drawing.update({
    where: { id: drawingId },
    data: kind === "pdf" ? { pdfFileId: null } : { svgFileId: null, svgPositions: [] },
  });
  await releaseFile(fileId);
  await writeAudit({
    action: "UPDATE",
    entityType: "Drawing",
    entityId: drawingId,
    actorId: actor.id,
    before: { [kind]: fileId },
    after: { [kind]: null },
    ipAddress: await clientIp(),
  });
  revalidate(drawing.productModelId);
}

export async function deleteDrawing(drawingId: string): Promise<void> {
  const actor = await requireAdmin();
  const drawing = await db.drawing.findUnique({ where: { id: drawingId } });
  if (!drawing) return;
  // Delovi ostaju u tabeli, samo više nisu vezani za ovaj crtež.
  await db.drawing.delete({ where: { id: drawingId } });
  await releaseDrawingFiles(drawing);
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
