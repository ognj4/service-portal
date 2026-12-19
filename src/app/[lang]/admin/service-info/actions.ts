"use server";
// Server Actions for service info and bulletins: new, edit, file, publish, device links and delete.
// A technician (TECHNICIAN) creates new ones (published at once, internal) and edits and deletes only their own;
// only admins change publishing and visibility.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin, requireContributor } from "@/lib/auth/dal";
import { canAccessAdmin, canEditContent } from "@/lib/auth/roles";
import { clientIp } from "@/lib/auth/session";
import { fieldErrors, type FormState } from "@/lib/auth/validation";
import { documentFormValues } from "@/lib/documents/documents";
import { SERVICE_INFO_FIELDS, ServiceInfoSchema } from "@/lib/service-info/service-info";
import { checkDocument } from "@/lib/storage/file-type";
import { releaseFile, storeDocument } from "@/lib/storage/files";
import type { LinkState } from "@/app/[lang]/admin/documents/actions";
import type { PublishStatus } from "@/generated/prisma/enums";
import { textEquals } from "@/lib/search-text";

const listPath = "/admin/service-info";
const itemPath = (id: string) => `/admin/service-info/${id}`;

/**
 * The signed-in user who may edit this service info (an admin, or the technician who created it).
 * null if the item doesn't exist or isn't theirs.
 */
async function editor(id: string) {
  const actor = await requireContributor();
  const info = await db.serviceInfo.findUnique({ where: { id }, select: { createdById: true } });
  return info && canEditContent(actor, info.createdById) ? actor : null;
}

/** File from the form (optional), checked by its content. */
async function readOptionalFile(formData: FormData): Promise<File | null | { error: string }> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return null;
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const error = checkDocument(file.name, file.size, head);
  return error ? { error } : file;
}

/** Shared form check: fields, unique number and brand. */
async function parseForm(formData: FormData, id: string | null) {
  const values = documentFormValues(formData, SERVICE_INFO_FIELDS);
  const parsed = ServiceInfoSchema.safeParse(values);
  if (!parsed.success) return { values, state: { errors: fieldErrors(parsed.error), values } as FormState };
  const taken = await db.serviceInfo.findFirst({
    where: { number: textEquals(parsed.data.number), ...(id ? { NOT: { id } } : {}) },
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
  const actor = await requireContributor();
  const result = await parseForm(formData, null);
  if (!result.data) return result.state!;
  const stored = result.file ? await storeDocument(result.file, actor.id) : null;
  // Technicians publish right away, but only internally (employees and technicians); an admin checks later.
  const technician = !canAccessAdmin(actor.role);
  const info = await db.serviceInfo.create({
    data: {
      ...result.data,
      ...(technician ? { visibility: "INTERNAL", publishStatus: "PUBLISHED", publishedAt: new Date() } : {}),
      fileId: stored?.id ?? null,
      createdById: actor.id,
      updatedById: actor.id,
    },
  });
  await writeAudit({
    action: "CREATE",
    entityType: "ServiceInfo",
    entityId: info.id,
    actorId: actor.id,
    after: { number: info.number, title: info.title, type: info.type, visibility: info.visibility, publishStatus: info.publishStatus },
    ipAddress: await clientIp(),
  });
  revalidatePath(listPath);
  if (technician) revalidatePath("/service-info");
  redirect(itemPath(info.id));
}

export async function updateServiceInfo(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await editor(id);
  const before = actor && (await db.serviceInfo.findUnique({ where: { id } }));
  if (!actor || !before) return { message: "This item no longer exists." };
  const result = await parseForm(formData, id);
  if (!result.data) return result.state!;
  // Only admins change visibility.
  const { visibility, ...data } = result.data;
  const stored = result.file ? await storeDocument(result.file, actor.id) : null;
  await db.serviceInfo.update({
    where: { id },
    data: {
      ...data,
      ...(canAccessAdmin(actor.role) && visibility ? { visibility } : {}),
      ...(stored ? { fileId: stored.id } : {}),
      updatedById: actor.id,
    },
  });
  // We delete the old file only after the new one is saved.
  if (stored && before.fileId && before.fileId !== stored.id) await releaseFile(before.fileId);
  await writeAudit({
    action: "UPDATE",
    entityType: "ServiceInfo",
    entityId: id,
    actorId: actor.id,
    before: { number: before.number, title: before.title, type: before.type, visibility: before.visibility },
    after: { number: data.number, title: data.title, type: data.type, visibility: visibility ?? before.visibility, newFile: !!stored },
    ipAddress: await clientIp(),
  });
  revalidatePath(listPath);
  revalidatePath(itemPath(id));
  return { success: true, message: stored ? "Saved with the new file." : "Saved.", values: result.values };
}

export async function removeServiceInfoFile(id: string): Promise<void> {
  const actor = await editor(id);
  if (!actor) return;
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
      // We remember the first publish (for notifications and ordering).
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

/** Device link: "<productId>" (all revisions) or "<productId>:<revisionId>". */
export async function addServiceInfoLink(id: string, _prev: LinkState, formData: FormData): Promise<LinkState> {
  const actor = await editor(id);
  if (!actor) return { error: "This item no longer exists." };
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
  await requireContributor();
  const link = await db.serviceInfoLink.findUnique({ where: { id: linkId } });
  const actor = link && (await editor(link.serviceInfoId));
  if (!link || !actor) return;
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

/** Delete from the list: the list stays open (with its filters). */
export async function deleteServiceInfoFromList(id: string): Promise<{ error?: string }> {
  return removeServiceInfo(id);
}

async function removeServiceInfo(id: string): Promise<{ error?: string }> {
  const actor = await editor(id);
  const info = actor && (await db.serviceInfo.findUnique({ where: { id }, select: { number: true, title: true, fileId: true } }));
  if (!actor || !info) return {};
  await db.serviceInfo.delete({ where: { id } });
  if (info.fileId) await releaseFile(info.fileId);
  await writeAudit({ action: "DELETE", entityType: "ServiceInfo", entityId: id, actorId: actor.id, before: { number: info.number, title: info.title }, ipAddress: await clientIp() });
  revalidatePath(listPath);
  revalidatePath("/service-info");
  return {};
}
