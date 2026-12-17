"use server";
// Server Actions za rezervne delove: čuvanje (novi ili izmena) i brisanje.
// Svaka akcija sama zove requireAdmin.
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

/** Lanac zamena od dela nadole (deo, njegova zamena, zamena zamene...), najviše 100 koraka. */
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

  // Deo ide u poslednji nivo stabla (podgrupu). Kategorija koju deo već ima ostaje i ako je u međuvremenu dobila podkategorije.
  if (data.partCategoryId && data.partCategoryId !== before?.partCategoryId) {
    const category = await db.partCategory.findUnique({ where: { id: data.partCategoryId }, select: { _count: { select: { children: true } } } });
    if (!category) return { errors: { partCategoryId: ["Select an existing category."] }, values };
    if (category._count.children > 0) return { errors: { partCategoryId: ["Select the last level (subgroup), not a group."] }, values };
  }

  const taken = await db.sparePart.findFirst({
    where: { partNumber: { equals: data.partNumber, mode: "insensitive" }, ...(id ? { NOT: { id } } : {}) },
    select: { id: true },
  });
  if (taken) return { errors: { partNumber: ["Another part already uses this part number."] }, values };

  let replacedById: string | null = null;
  if (replacementPartNumber) {
    const replacement = await db.sparePart.findFirst({
      where: { partNumber: { equals: replacementPartNumber, mode: "insensitive" } },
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
    // Slug (šifra u linku) se pravi za novi deo i menja samo kad se promeni šifra dela.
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
  // "Save & add next": odmah prazna forma za sledeći deo, sa porukom koji je deo sačuvan.
  if (formData.get("next") === "new") redirect(`/admin/parts/new?saved=${part.id}`);
  redirect(`/admin/parts/${part.id}`);
}

/** Brisanje dela koji nije ni na jednoj poziciji. Deo koji se koristi se arhivira. */
export async function deletePart(id: string): Promise<{ error?: string }> {
  const result = await removePart(id);
  if (result.error) return result;
  redirect("/admin/parts");
}

/** "Compatible with" iz liste delova (izmena na licu mesta). Prazno briše tekst. */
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

/** Brisanje iz liste delova: lista ostaje otvorena (sa filterima). */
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
// Masovne akcije iz liste delova
// ---------------------------------------------------------------------------

export type PartBulkTarget = { ids: string[] } | { filter: PartAdminFilter };
export type PartBulkResult = { changed?: number; skipped?: number; error?: string };

const BULK_LIMIT = 5000;
const BULK_CHUNK = 500;

/** Uslov za označene delove ili za sve koji odgovaraju filteru (filter se ponovo primenjuje na serveru). */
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
 * Masovna promena statusa delova. Delovi koji već imaju taj status se preskaču,
 * a za svaki promenjeni ide poseban red u audit log.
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
 * Masovno brisanje delova. Delovi koji su u listi delova nekog uređaja se ne brišu
 * (isto kao pojedinačno brisanje) i vraćaju se kao `skipped`; njih treba arhivirati.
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
      // Ponovo proveravamo upotrebu, ako je neko u međuvremenu dodao deo uređaju.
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
 * Masovno postavljanje kategorije dela (podgrupe). null skida kategoriju.
 * Delovi koji već imaju tu kategoriju se preskaču; za svaki promenjeni ide red u audit log.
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
