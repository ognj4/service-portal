"use server";
// Server Actions for document types (Owner manual, Service manual...).
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { DocumentTypeSchema } from "@/lib/documents/documents";
import { textEquals } from "@/lib/search-text";

/** New type (no id) or edit of an existing one (id as a bound argument). */
export async function saveDocumentType(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const values = formValues(formData, ["name", "sortOrder", "nameEn", "nameSl"]);
  const parsed = DocumentTypeSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const taken = await db.documentType.findFirst({
    where: { name: textEquals(parsed.data.name), ...(id ? { NOT: { id } } : {}) },
    select: { id: true },
  });
  if (taken) return { errors: { name: ["This type already exists."] }, values };

  const before = id ? await db.documentType.findUnique({ where: { id } }) : null;
  if (id && !before) return { message: "This type no longer exists.", values };
  const type = id
    ? await db.documentType.update({ where: { id }, data: parsed.data })
    : await db.documentType.create({ data: parsed.data });

  await writeAudit({
    action: id ? "UPDATE" : "CREATE",
    entityType: "DocumentType",
    entityId: type.id,
    actorId: actor.id,
    before: before ? { name: before.name, sortOrder: before.sortOrder } : undefined,
    after: { name: type.name, sortOrder: type.sortOrder },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/document-types");
  // New type: empty form. Edit: the saved values stay.
  return id ? { success: true, message: "Saved.", values } : { success: true, message: `${type.name} added.` };
}

/** Deletes a type that no document uses. */
export async function deleteDocumentType(id: string): Promise<{ error?: string }> {
  const actor = await requireAdmin();
  const type = await db.documentType.findUnique({
    where: { id },
    select: { name: true, _count: { select: { documents: true } } },
  });
  if (!type) return {};
  if (type._count.documents > 0) {
    return { error: `${type.name} is used by documents (${type._count.documents}). Change their type first.` };
  }
  await db.documentType.delete({ where: { id } });
  await writeAudit({
    action: "DELETE",
    entityType: "DocumentType",
    entityId: id,
    actorId: actor.id,
    before: { name: type.name },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/document-types");
  return {};
}
