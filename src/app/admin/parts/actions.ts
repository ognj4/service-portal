"use server";
// Server Actions za rezervne delove: čuvanje (novi ili izmena) i brisanje.
// Svaka akcija sama zove requireAdmin.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { canReplace, PART_FIELDS, PartSchema } from "@/lib/parts/parts";
import { releaseFile } from "@/lib/storage/files";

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

  const part = id
    ? await db.sparePart.update({ where: { id }, data: { ...data, replacedById, updatedById: actor.id } })
    : await db.sparePart.create({ data: { ...data, replacedById, createdById: actor.id, updatedById: actor.id } });

  const summary = (p: { partNumber: string; name: string; status: string; replacedById: string | null }) => ({
    partNumber: p.partNumber,
    name: p.name,
    status: p.status,
    replacedById: p.replacedById,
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
  redirect(`/admin/parts/${part.id}`);
}

/** Brisanje dela koji nije ni na jednoj poziciji. Deo koji se koristi se arhivira. */
export async function deletePart(id: string): Promise<{ error?: string }> {
  const result = await removePart(id);
  if (result.error) return result;
  redirect("/admin/parts");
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
    return { error: `${part.partNumber} is used in ${part._count.productParts} products. Remove it from their spare part lists first, or archive it.` };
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
