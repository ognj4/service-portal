"use server";
// Server Actions za servisne informacije i biltene: nova, izmena, fajl, objava, veze sa uređajima i brisanje.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { fieldErrors, type FormState } from "@/lib/auth/validation";
import { documentFormValues } from "@/lib/documents/documents";
import { SERVICE_INFO_FIELDS, ServiceInfoSchema } from "@/lib/service-info/service-info";
import { checkDocument } from "@/lib/storage/file-type";
import { releaseFile, storeDocument } from "@/lib/storage/files";
import type { LinkState } from "@/app/[lang]/admin/documents/actions";
import type { PublishStatus } from "@/generated/prisma/enums";

const listPath = "/admin/service-info";
const itemPath = (id: string) => `/admin/service-info/${id}`;

/** Fajl iz forme (nije obavezan), proveren po sadržaju. */
async function readOptionalFile(formData: FormData): Promise<File | null | { error: string }> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return null;
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const error = checkDocument(file.name, file.size, head);
  return error ? { error } : file;
}

/** Zajednička provera forme: polja, jedinstven broj i brend. */
async function parseForm(formData: FormData, id: string | null) {
  const values = documentFormValues(formData, SERVICE_INFO_FIELDS);
  const parsed = ServiceInfoSchema.safeParse(values);
  if (!parsed.success) return { values, state: { errors: fieldErrors(parsed.error), values } as FormState };
  const taken = await db.serviceInfo.findFirst({
    where: { number: { equals: parsed.data.number, mode: "insensitive" }, ...(id ? { NOT: { id } } : {}) },
    select: { id: true },
  });
  if (taken) return { values, state: { errors: { number: ["This number is already used."] }, values } as FormState };
  if (parsed.data.brandId && !(await db.brand.findUnique({ where: { id: parsed.data.brandId }, select: { id: true } }))) {
    return { values, state: { errors: { brandId: ["Select a brand."] }, values } as FormState };
  }
  const file = await readOptionalFile(formData);
  if (file && "error" in file) return { values, state: { errors: { file: [file.error] }, values } as FormState };
  return { values, data: parsed.data, file };
}

export async function createServiceInfo(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const result = await parseForm(formData, null);
  if (!result.data) return result.state!;
  const stored = result.file ? await storeDocument(result.file, actor.id) : null;
  const info = await db.serviceInfo.create({
    data: { ...result.data, fileId: stored?.id ?? null, createdById: actor.id, updatedById: actor.id },
  });
  await writeAudit({
    action: "CREATE",
    entityType: "ServiceInfo",
    entityId: info.id,
    actorId: actor.id,
    after: { number: info.number, title: info.title, type: info.type },
    ipAddress: await clientIp(),
  });
  revalidatePath(listPath);
  redirect(itemPath(info.id));
}

export async function updateServiceInfo(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const before = await db.serviceInfo.findUnique({ where: { id } });
  if (!before) return { message: "This item no longer exists." };
  const result = await parseForm(formData, id);
  if (!result.data) return result.state!;
  const stored = result.file ? await storeDocument(result.file, actor.id) : null;
  await db.serviceInfo.update({
    where: { id },
    data: { ...result.data, ...(stored ? { fileId: stored.id } : {}), updatedById: actor.id },
  });
  // Stari fajl brišemo tek kad je novi sačuvan.
  if (stored && before.fileId && before.fileId !== stored.id) await releaseFile(before.fileId);
  await writeAudit({
    action: "UPDATE",
    entityType: "ServiceInfo",
    entityId: id,
    actorId: actor.id,
    before: { number: before.number, title: before.title, type: before.type },
    after: { number: result.data.number, title: result.data.title, type: result.data.type, newFile: !!stored },
    ipAddress: await clientIp(),
  });
  revalidatePath(listPath);
  revalidatePath(itemPath(id));
  return { success: true, message: stored ? "Saved with the new file." : "Saved.", values: result.values };
}

export async function removeServiceInfoFile(id: string): Promise<void> {
  const actor = await requireAdmin();
  const info = await db.serviceInfo.findUnique({ where: { id }, select: { fileId: true } });
  if (!info?.fileId) return;
  await db.serviceInfo.update({ where: { id }, data: { fileId: null, updatedById: actor.id } });
  await releaseFile(info.fileId);
  await writeAudit({ action: "UPDATE", entityType: "ServiceInfo", entityId: id, actorId: actor.id, before: { fileId: info.fileId }, after: { fileId: null }, ipAddress: await clientIp() });
  revalidatePath(itemPath(id));
}

export async function setServiceInfoStatus(id: string, status: PublishStatus): Promise<void> {
  const actor = await requireAdmin();
  const before = await db.serviceInfo.findUnique({ where: { id }, select: { publishStatus: true, publishedAt: true } });
  if (!before || before.publishStatus === status) return;
  await db.serviceInfo.update({
    where: { id },
    data: {
      publishStatus: status,
      updatedById: actor.id,
      // Pamtimo prvu objavu (za obaveštenja i redosled).
      ...(status === "PUBLISHED" && !before.publishedAt ? { publishedAt: new Date() } : {}),
    },
  });
  await writeAudit({
    action: status === "PUBLISHED" ? "PUBLISH" : status === "ARCHIVED" ? "ARCHIVE" : "UPDATE",
    entityType: "ServiceInfo",
    entityId: id,
    actorId: actor.id,
    before: { publishStatus: before.publishStatus },
    after: { publishStatus: status },
    ipAddress: await clientIp(),
  });
  revalidatePath(listPath);
  revalidatePath(itemPath(id));
}

/** Veza sa uređajem: "<productId>" (sve revizije) ili "<productId>:<revisionId>". */
export async function addServiceInfoLink(id: string, _prev: LinkState, formData: FormData): Promise<LinkState> {
  const actor = await requireAdmin();
  const [productId, revisionId = null] = String(formData.get("target") ?? "").split(":");
  if (!productId) return { error: "Select a device." };
  const product = await db.productModel.findUnique({
    where: { id: productId },
    select: { id: true, name: true, revisions: { select: { id: true, label: true } } },
  });
  const revision = revisionId ? product?.revisions.find((r) => r.id === revisionId) : null;
  if (!product || (revisionId && !revision)) return { error: "This device no longer exists." };
  const existing = await db.serviceInfoLink.findFirst({
    where: { serviceInfoId: id, productModelId: productId, productRevisionId: revisionId },
    select: { id: true },
  });
  if (existing) return { error: "This link already exists." };
  const link = await db.serviceInfoLink.create({ data: { serviceInfoId: id, productModelId: productId, productRevisionId: revisionId } });
  await writeAudit({
    action: "CREATE",
    entityType: "ServiceInfoLink",
    entityId: link.id,
    actorId: actor.id,
    after: { serviceInfoId: id, productModelId: productId, productRevisionId: revisionId },
    ipAddress: await clientIp(),
  });
  revalidatePath(itemPath(id));
  return { success: `Linked to ${revision ? `${product.name}, revision ${revision.label}` : product.name}.` };
}

export async function removeServiceInfoLink(linkId: string): Promise<void> {
  const actor = await requireAdmin();
  const link = await db.serviceInfoLink.findUnique({ where: { id: linkId } });
  if (!link) return;
  await db.serviceInfoLink.delete({ where: { id: linkId } });
  await writeAudit({
    action: "DELETE",
    entityType: "ServiceInfoLink",
    entityId: linkId,
    actorId: actor.id,
    before: { serviceInfoId: link.serviceInfoId, productModelId: link.productModelId, productRevisionId: link.productRevisionId },
    ipAddress: await clientIp(),
  });
  revalidatePath(itemPath(link.serviceInfoId));
}

export async function deleteServiceInfo(id: string): Promise<{ error?: string }> {
  await removeServiceInfo(id);
  redirect(listPath);
}

/** Brisanje iz liste: lista ostaje otvorena (sa filterima). */
export async function deleteServiceInfoFromList(id: string): Promise<{ error?: string }> {
  return removeServiceInfo(id);
}

async function removeServiceInfo(id: string): Promise<{ error?: string }> {
  const actor = await requireAdmin();
  const info = await db.serviceInfo.findUnique({ where: { id }, select: { number: true, title: true, fileId: true } });
  if (!info) return {};
  await db.serviceInfo.delete({ where: { id } });
  if (info.fileId) await releaseFile(info.fileId);
  await writeAudit({ action: "DELETE", entityType: "ServiceInfo", entityId: id, actorId: actor.id, before: { number: info.number, title: info.title }, ipAddress: await clientIp() });
  revalidatePath(listPath);
  return {};
}
