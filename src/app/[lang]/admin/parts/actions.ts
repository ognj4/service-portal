"use server";
// Server Actions for spare parts: save (new or edit) and delete.
// Each action calls requireAdmin itself.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { canReplace, PART_FIELDS, PartSchema } from "@/lib/parts/parts";
import { releaseFile } from "@/lib/storage/files";
import { partSlugs } from "@/lib/catalog/link-lookup";
import type { PartStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { isPartStatus, normalizePartFilter, partListWhere, type PartAdminFilter } from "@/lib/parts/admin-filter";
import { partCategoryBranch } from "../part-categories/options";
import { textEquals } from "@/lib/search-text";

/** Chain of replacements from a part down (the part, its replacement, the replacement's replacement...), at most 100 steps. */
async function supersessionChain(startId: string) {
  const chain: { id: string; replacedById: string | null }[] = [];
  let id: string | null = startId;
  while (id && chain.length < 100 && !chain.some((p) => p.id === id)) {
    const part: { id: string; replacedById: string | null } | null = await db.sparePart.findUnique({
      where: { id },
      select: { id: true, replacedById: true },
    });
    if (!part) break;
    chain.push(part);
    id = part.replacedById;
  }
  return chain;
}

export async function savePart(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "") || null;
  const values = formValues(formData, PART_FIELDS);
  const parsed = PartSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const { replacementPartNumber, ...data } = parsed.data;

  const before = id ? await db.sparePart.findUnique({ where: { id } }) : null;
  if (id && !before) return { message: "This part no longer exists.", values };

  // A part goes into the last level of the tree (subgroup). A category the part already has stays even if it got subcategories since.
  if (data.partCategoryId && data.partCategoryId !== before?.partCategoryId) {
    const category = await db.partCategory.findUnique({ where: { id: data.partCategoryId }, select: { _count: { select: { children: true } } } });
    if (!category) return { errors: { partCategoryId: ["Select an existing category."] }, values };
    if (category._count.children > 0) return { errors: { partCategoryId: ["Select the last level (subgroup), not a group."] }, values };
  }

  const taken = await db.sparePart.findFirst({
    where: { partNumber: textEquals(data.partNumber), ...(id ? { NOT: { id } } : {}) },
    select: { id: true },
  });
  if (taken) return { errors: { partNumber: ["Another part already uses this part number."] }, values };

  let replacedById: string | null = null;
  if (replacementPartNumber) {
    const replacement = await db.sparePart.findFirst({
      where: { partNumber: textEquals(replacementPartNumber) },
      select: { id: true },
    });
    if (!replacement) {
      return { errors: { replacementPartNumber: [`No part with number ${replacementPartNumber}. Add it first.`] }, values };
    }
    const chain = await supersessionChain(replacement.id);
    if (!canReplace(chain, id ?? "", replacement.id)) {
      return { errors: { replacementPartNumber: ["A part cannot be replaced by itself or by a part it replaces."] }, values };
    }
    replacedById = replacement.id;
  }

  const part = await db.$transaction(async (tx) => {
    // The slug (code in the link) is made for a new part and changes only when the part number changes.
    const slug =
      !before || before.partNumber !== data.partNumber ? (await partSlugs(tx, [data.partNumber], id ?? undefined))[0] : undefined;
    return id
      ? await tx.sparePart.update({ where: { id }, data: { ...data, ...(slug ? { slug } : {}), replacedById, updatedById: actor.id } })
      : await tx.sparePart.create({
          data: { ...data, slug: slug!, replacedById, createdById: actor.id, updatedById: actor.id },
        });
  });

  const summary = (p: { partNumber: string; name: string; status: string; replacedById: string | null; compatibleWith: string | null; partCategoryId: string | null }) => ({
    partNumber: p.partNumber,
    name: p.name,
    status: p.status,
    replacedById: p.replacedById,
    compatibleWith: p.compatibleWith,
    partCategoryId: p.partCategoryId,
  });
  await writeAudit({
    action: id ? "UPDATE" : "CREATE",
    entityType: "SparePart",
    entityId: part.id,
    actorId: actor.id,
    before: before ? summary(before) : undefined,
    after: summary(part),
    ipAddress: await clientIp(),
  });

  revalidatePath("/admin/parts");
  revalidatePath("/parts", "layout");
  // "Save & add next": an empty form right away for the next part, with a message about which part was saved.
  if (formData.get("next") === "new") redirect(`/admin/parts/new?saved=${part.id}`);
  redirect(`/admin/parts/${part.id}`);
}

/** Deletes a part that is not in any parts list. A part that is in use is archived. */
export async function deletePart(id: string): Promise<{ error?: string }> {
  const result = await removePart(id);
  if (result.error) return result;
  redirect("/admin/parts");
}

/** "Compatible with" from the parts list (edited in place). Empty clears the text. */
export async function savePartCompatibleWith(id: string, text: string): Promise<{ error?: string; value?: string | null }> {
  const actor = await requireAdmin();
  const value = String(text ?? "").trim() || null;
  if (value && value.length > 2000) return { error: "Compatible with is too long." };
  const before = await db.sparePart.findUnique({ where: { id }, select: { compatibleWith: true } });
  if (!before) return { error: "This part no longer exists." };
  if (before.compatibleWith === value) return { value };
  await db.sparePart.update({ where: { id }, data: { compatibleWith: value, updatedById: actor.id } });
  await writeAudit({
    action: "UPDATE",
    entityType: "SparePart",
    entityId: id,
    actorId: actor.id,
    before: { compatibleWith: before.compatibleWith },
    after: { compatibleWith: value },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/parts");
  revalidatePath("/admin/products", "layout");
  revalidatePath("/parts", "layout");
  return { value };
}

/** Delete from the parts list: the list stays open (with its filters). */
export async function deletePartFromList(id: string): Promise<{ error?: string }> {
  return removePart(id);
}

async function removePart(id: string): Promise<{ error?: string }> {
  const actor = await requireAdmin();
  const part = await db.sparePart.findUnique({
    where: { id },
    select: { partNumber: true, name: true, imageFileId: true, _count: { select: { productParts: true } } },
  });
  if (!part) return {};
  if (part._count.productParts > 0) {
    return { error: `${part.partNumber} is used in products (${part._count.productParts}). Remove it from their spare part lists first, or archive it.` };
  }
  await db.sparePart.delete({ where: { id } });
  if (part.imageFileId) await releaseFile(part.imageFileId);
  await writeAudit({
    action: "DELETE",
    entityType: "SparePart",
    entityId: id,
    actorId: actor.id,
    before: { partNumber: part.partNumber, name: part.name },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/parts");
  return {};
}

// ---------------------------------------------------------------------------
// Bulk actions from the parts list
// ---------------------------------------------------------------------------

export type PartBulkTarget = { ids: string[] } | { filter: PartAdminFilter };
export type PartBulkResult = { changed?: number; skipped?: number; error?: string };

const BULK_LIMIT = 5000;
const BULK_CHUNK = 500;

/** Filter for the selected parts or for all that match the filter (the filter is applied again on the server). */
async function bulkWhere(target: PartBulkTarget): Promise<{ where?: Prisma.SparePartWhereInput; error?: string }> {
  if ("ids" in target) {
    const ids = Array.isArray(target.ids) ? [...new Set(target.ids.filter((id) => typeof id === "string"))] : [];
    if (ids.length === 0) return { error: "Select at least one part." };
    if (ids.length > BULK_LIMIT) return { error: `At most ${BULK_LIMIT} parts at once.` };
    return { where: { id: { in: ids } } };
  }
  const filter = normalizePartFilter(target.filter ?? {});
  const [shops, categoryIds] = await Promise.all([
    db.webshop.findMany({ where: { status: "ACTIVE" }, select: { id: true } }),
    partCategoryBranch(filter.category),
  ]);
  return { where: partListWhere(filter, shops.map((s) => s.id), categoryIds) };
}

/**
 * Bulk status change for parts. Parts that already have that status are skipped,
 * and each changed part gets its own audit log row.
 */
export async function setPartsStatus(target: PartBulkTarget, status: PartStatus): Promise<PartBulkResult> {
  const actor = await requireAdmin();
  if (!isPartStatus(status)) return { error: "Unknown status." };
  const { where, error } = await bulkWhere(target);
  if (!where) return { error };

  const parts = await db.sparePart.findMany({
    where: { AND: [where, { status: { not: status } }] },
    select: { id: true, status: true },
    take: BULK_LIMIT + 1,
  });
  if (parts.length > BULK_LIMIT) return { error: `More than ${BULK_LIMIT} parts match. Narrow the filter.` };
  if (parts.length === 0) return { changed: 0 };

  const ipAddress = await clientIp();
  const action = status === "ARCHIVED" ? "ARCHIVE" : "UPDATE";
  for (let i = 0; i < parts.length; i += BULK_CHUNK) {
    const chunk = parts.slice(i, i + BULK_CHUNK);
    await db.$transaction([
      db.sparePart.updateMany({
        where: { id: { in: chunk.map((p) => p.id) } },
        data: { status, updatedById: actor.id },
      }),
      db.auditLog.createMany({
        data: chunk.map((p) => ({
          action,
          entityType: "SparePart",
          entityId: p.id,
          actorId: actor.id,
          before: { status: p.status },
          after: { status },
          ipAddress,
        })),
      }),
    ]);
  }

  revalidatePath("/admin/parts", "layout");
  revalidatePath("/parts", "layout");
  return { changed: parts.length };
}

/**
 * Bulk delete of parts. Parts that are in a device's parts list are not deleted
 * (same as a single delete) and come back as `skipped`; those should be archived.
 */
export async function deleteParts(target: PartBulkTarget): Promise<PartBulkResult> {
  const actor = await requireAdmin();
  const { where, error } = await bulkWhere(target);
  if (!where) return { error };

  const parts = await db.sparePart.findMany({
    where,
    select: { id: true, partNumber: true, name: true, imageFileId: true, _count: { select: { productParts: true } } },
    take: BULK_LIMIT + 1,
  });
  if (parts.length > BULK_LIMIT) return { error: `More than ${BULK_LIMIT} parts match. Narrow the filter.` };
  const removable = parts.filter((p) => p._count.productParts === 0);
  const skipped = parts.length - removable.length;
  if (removable.length === 0) return { changed: 0, skipped };

  const ipAddress = await clientIp();
  for (let i = 0; i < removable.length; i += BULK_CHUNK) {
    const chunk = removable.slice(i, i + BULK_CHUNK);
    await db.$transaction([
      // We check usage again, in case someone added the part to a device in the meantime.
      db.sparePart.deleteMany({ where: { id: { in: chunk.map((p) => p.id) }, productParts: { none: {} } } }),
      db.auditLog.createMany({
        data: chunk.map((p) => ({
          action: "DELETE" as const,
          entityType: "SparePart",
          entityId: p.id,
          actorId: actor.id,
          before: { partNumber: p.partNumber, name: p.name },
          ipAddress,
        })),
      }),
    ]);
  }
  for (const part of removable) if (part.imageFileId) await releaseFile(part.imageFileId);

  revalidatePath("/admin/parts", "layout");
  revalidatePath("/parts", "layout");
  return { changed: removable.length, skipped };
}

/**
 * Bulk set of the part category (subgroup). null removes the category.
 * Parts that already have that category are skipped; each changed part gets an audit log row.
 */
export async function setPartsCategory(target: PartBulkTarget, categoryId: string | null): Promise<PartBulkResult> {
  const actor = await requireAdmin();
  if (categoryId !== null) {
    const category = typeof categoryId === "string" ? await db.partCategory.findUnique({ where: { id: categoryId }, select: { _count: { select: { children: true } } } }) : null;
    if (!category) return { error: "Select an existing category." };
    if (category._count.children > 0) return { error: "Select the last level (subgroup), not a group." };
  }
  const { where, error } = await bulkWhere(target);
  if (!where) return { error };

  const parts = await db.sparePart.findMany({
    where: { AND: [where, categoryId === null ? { partCategoryId: { not: null } } : { OR: [{ partCategoryId: null }, { partCategoryId: { not: categoryId } }] }] },
    select: { id: true, partCategoryId: true },
    take: BULK_LIMIT + 1,
  });
  if (parts.length > BULK_LIMIT) return { error: `More than ${BULK_LIMIT} parts match. Narrow the filter.` };
  if (parts.length === 0) return { changed: 0 };

  const ipAddress = await clientIp();
  for (let i = 0; i < parts.length; i += BULK_CHUNK) {
    const chunk = parts.slice(i, i + BULK_CHUNK);
    await db.$transaction([
      db.sparePart.updateMany({
        where: { id: { in: chunk.map((p) => p.id) } },
        data: { partCategoryId: categoryId, updatedById: actor.id },
      }),
      db.auditLog.createMany({
        data: chunk.map((p) => ({
          action: "UPDATE" as const,
          entityType: "SparePart",
          entityId: p.id,
          actorId: actor.id,
          before: { partCategoryId: p.partCategoryId },
          after: { partCategoryId: categoryId },
          ipAddress,
        })),
      }),
    ]);
  }

  revalidatePath("/admin/parts", "layout");
  revalidatePath("/admin/part-categories", "layout");
  revalidatePath("/parts", "layout");
  return { changed: parts.length };
}
