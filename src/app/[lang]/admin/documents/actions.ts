"use server";
// Server Actions for documents: new document with its first version, editing details, new versions,
// publishing, device links and deleting. Each action checks the role itself.
// A technician (TECHNICIAN) creates new documents (published at once, internal) and edits and deletes only their own;
// only admins change publishing and visibility.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin, requireContributor } from "@/lib/auth/dal";
import { canAccessAdmin, canEditContent } from "@/lib/auth/roles";
import { PUBLIC_PRODUCT } from "@/lib/catalog/queries";
import { clientIp } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import {
  DOCUMENT_FIELDS,
  DocumentSchema,
  documentFormValues,
  VERSION_FIELDS,
  VersionSchema,
} from "@/lib/documents/documents";
import { checkDocument } from "@/lib/storage/file-type";
import { releaseFile, storeDocument } from "@/lib/storage/files";
import type { PublishStatus } from "@/generated/prisma/enums";

function documentPath(id: string) {
  return `/admin/documents/${id}`;
}

/**
 * The signed-in user who may edit this document (an admin, or the technician who created it).
 * null if the document doesn't exist or isn't theirs.
 */
async function editor(id: string) {
  const actor = await requireContributor();
  const document = await db.document.findUnique({ where: { id }, select: { createdById: true } });
  return document && canEditContent(actor, document.createdById) ? actor : null;
}

/** File from the form, checked by its content. */
async function readDocumentFile(formData: FormData): Promise<File | { error: string }> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a PDF or Word (DOCX) file." };
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const error = checkDocument(file.name, file.size, head);
  return error ? { error } : file;
}

/** New document with its first file version. If opened from a device page, it is linked to that device right away. */
export async function createDocument(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireContributor();
  // Technicians publish right away, but only internally (employees and technicians); an admin checks later.
  const technician = !canAccessAdmin(actor.role);
  const values = documentFormValues(formData, [...DOCUMENT_FIELDS, ...VERSION_FIELDS, "productId"]);

  const parsed = DocumentSchema.safeParse(values);
  const version = VersionSchema.safeParse(values);
  if (!parsed.success || !version.success) {
    return {
      errors: {
        ...(parsed.success ? {} : fieldErrors(parsed.error)),
        ...(version.success ? {} : fieldErrors(version.error)),
      },
      values,
    };
  }
  const file = await readDocumentFile(formData);
  if ("error" in file) return { errors: { file: [file.error] }, values };

  const type = await db.documentType.findUnique({ where: { id: parsed.data.typeId }, select: { id: true } });
  if (!type) return { errors: { typeId: ["Select a document type."] }, values };
  const product = values.productId
    ? await db.productModel.findFirst({ where: { id: values.productId, ...(technician ? PUBLIC_PRODUCT : {}) }, select: { id: true } })
    : null;

  const stored = await storeDocument(file, actor.id);
  const document = await db.document.create({
    data: {
      ...parsed.data,
      ...(technician ? { visibility: "INTERNAL", publishStatus: "PUBLISHED" } : {}),
      createdById: actor.id,
      updatedById: actor.id,
      versions: { create: { ...version.data, fileId: stored.id, uploadedById: actor.id } },
      ...(product ? { links: { create: { productModelId: product.id } } } : {}),
    },
  });
  await writeAudit({
    action: "CREATE",
    entityType: "Document",
    entityId: document.id,
    actorId: actor.id,
    after: { title: document.title, typeId: document.typeId, file: stored.originalName, productId: product?.id ?? null },
    ipAddress: await clientIp(),
  });

  revalidatePath("/admin/documents");
  if (product) revalidatePath(`/admin/products/${product.id}`);
  redirect(documentPath(document.id));
}

/** Edit document details (title, type, languages...). The file changes through a new version. */
export async function updateDocument(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await editor(id);
  const values = documentFormValues(formData, DOCUMENT_FIELDS);
  const parsed = DocumentSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const before = actor && (await db.document.findUnique({ where: { id } }));
  if (!actor || !before) return { message: "This document no longer exists.", values };
  const type = await db.documentType.findUnique({ where: { id: parsed.data.typeId }, select: { id: true } });
  if (!type) return { errors: { typeId: ["Select a document type."] }, values };

  // Only admins change visibility.
  const { visibility, ...data } = parsed.data;
  const after = await db.document.update({
    where: { id },
    data: { ...data, ...(canAccessAdmin(actor.role) && visibility ? { visibility } : {}), updatedById: actor.id },
  });
  await writeAudit({
    action: "UPDATE",
    entityType: "Document",
    entityId: id,
    actorId: actor.id,
    before: { title: before.title, typeId: before.typeId, languages: before.languages, market: before.market, visibility: before.visibility },
    after: { title: after.title, typeId: after.typeId, languages: after.languages, market: after.market, visibility: after.visibility },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/documents");
  revalidatePath(documentPath(id));
  return { success: true, message: "Saved.", values };
}

/** New file version. The old version stays saved (users see it as outdated). */
export async function addDocumentVersion(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await editor(id);
  const values = formValues(formData, VERSION_FIELDS);
  const version = VersionSchema.safeParse(values);
  if (!version.success) return { errors: fieldErrors(version.error), values };

  const document = actor && (await db.document.findUnique({ where: { id }, select: { id: true } }));
  if (!actor || !document) return { message: "This document no longer exists.", values };
  const file = await readDocumentFile(formData);
  if ("error" in file) return { errors: { file: [file.error] }, values };

  const stored = await storeDocument(file, actor.id);
  const created = await db.documentVersion.create({
    data: { ...version.data, documentId: id, fileId: stored.id, uploadedById: actor.id },
  });
  await db.document.update({ where: { id }, data: { updatedById: actor.id } });
  await writeAudit({
    action: "CREATE",
    entityType: "DocumentVersion",
    entityId: created.id,
    actorId: actor.id,
    after: { documentId: id, versionLabel: created.versionLabel, file: stored.originalName },
    ipAddress: await clientIp(),
  });
  revalidatePath(documentPath(id));
  revalidatePath("/admin/documents");
  return { success: true, message: `Version ${created.versionLabel} uploaded. It is now the current version.` };
}

export async function setDocumentStatus(id: string, status: PublishStatus): Promise<void> {
  const actor = await requireAdmin();
  const before = await db.document.findUnique({ where: { id }, select: { publishStatus: true } });
  if (!before || before.publishStatus === status) return;

  await db.document.update({ where: { id }, data: { publishStatus: status, updatedById: actor.id } });
  await writeAudit({
    action: status === "PUBLISHED" ? "PUBLISH" : status === "ARCHIVED" ? "ARCHIVE" : "UPDATE",
    entityType: "Document",
    entityId: id,
    actorId: actor.id,
    before: { publishStatus: before.publishStatus },
    after: { publishStatus: status },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/documents");
  revalidatePath(documentPath(id));
}

export type LinkState = { error?: string; success?: string };

/**
 * Link to a device. The value from the list is "<productId>" (all revisions)
 * or "<productId>:<revisionId>" (that revision only).
 */
export async function addDocumentLink(id: string, _prev: LinkState, formData: FormData): Promise<LinkState> {
  const actor = await editor(id);
  if (!actor) return { error: "This document no longer exists." };
  const [productId, revisionId = null] = String(formData.get("target") ?? "").split(":");
  if (!productId) return { error: "Select a device." };

  // Technicians link only to devices everyone can see (not drafts).
  const product = await db.productModel.findFirst({
    where: { id: productId, ...(canAccessAdmin(actor.role) ? {} : PUBLIC_PRODUCT) },
    select: { id: true, name: true, revisions: { select: { id: true, label: true } } },
  });
  const revision = revisionId ? product?.revisions.find((r) => r.id === revisionId) : null;
  if (!product || (revisionId && !revision)) return { error: "This device no longer exists." };

  const existing = await db.documentLink.findFirst({
    where: { documentId: id, productModelId: productId, productRevisionId: revisionId },
    select: { id: true },
  });
  if (existing) return { error: "This link already exists." };

  const link = await db.documentLink.create({
    data: { documentId: id, productModelId: productId, productRevisionId: revisionId },
  });
  await writeAudit({
    action: "CREATE",
    entityType: "DocumentLink",
    entityId: link.id,
    actorId: actor.id,
    after: { documentId: id, productModelId: productId, productRevisionId: revisionId },
    ipAddress: await clientIp(),
  });
  revalidatePath(documentPath(id));
  revalidatePath(`/admin/products/${productId}`);
  const target = revision ? `${product.name}, revision ${revision.label}` : product.name;
  return { success: `Linked to ${target}.` };
}

export async function removeDocumentLink(linkId: string): Promise<void> {
  await requireContributor();
  const link = await db.documentLink.findUnique({ where: { id: linkId } });
  const actor = link && (await editor(link.documentId));
  if (!link || !actor) return;
  await db.documentLink.delete({ where: { id: linkId } });
  await writeAudit({
    action: "DELETE",
    entityType: "DocumentLink",
    entityId: linkId,
    actorId: actor.id,
    before: { documentId: link.documentId, productModelId: link.productModelId, productRevisionId: link.productRevisionId },
    ipAddress: await clientIp(),
  });
  revalidatePath(documentPath(link.documentId));
  revalidatePath(`/admin/products/${link.productModelId}`);
}

/** Deletes the document with all its versions. Files are deleted if nothing else uses them. */
export async function deleteDocument(id: string): Promise<{ error?: string }> {
  await removeDocument(id);
  redirect("/admin/documents");
}

/** Delete from the document list: the list stays open (with its filters). */
export async function deleteDocumentFromList(id: string): Promise<{ error?: string }> {
  return removeDocument(id);
}

async function removeDocument(id: string): Promise<{ error?: string }> {
  const actor = await editor(id);
  const document =
    actor &&
    (await db.document.findUnique({
      where: { id },
      select: { title: true, versions: { select: { fileId: true } } },
    }));
  if (!actor || !document) return {};

  await db.document.delete({ where: { id } });
  for (const fileId of new Set(document.versions.map((v) => v.fileId))) await releaseFile(fileId);
  await writeAudit({
    action: "DELETE",
    entityType: "Document",
    entityId: id,
    actorId: actor.id,
    before: { title: document.title, versions: document.versions.length },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/documents");
  return {};
}
