"use server";
// Server Actions za kategorije rezervnih delova: čuvanje (nova ili izmena), arhiviranje, brisanje i redosled.
// Svaka akcija sama zove requireAdmin.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { getT } from "@/lib/i18n/server";
import { clientIp } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { canMoveCategory } from "@/lib/catalog/category-tree";
import { byOrderThenName, moveInList, orderUpdates, type MoveDirection } from "@/lib/catalog/ordering";
import { PART_CATEGORY_FIELDS, PartCategorySchema } from "@/lib/parts/part-categories";
import type { RecordStatus } from "@/generated/prisma/enums";

/** Posle svake izmene: admin stablo, liste delova i stranica "Svi delovi". */
function revalidateAll() {
  revalidatePath("/admin/part-categories", "layout");
  revalidatePath("/admin/parts", "layout");
  revalidatePath("/parts", "layout");
}

export async function savePartCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "") || null;
  const values = formValues(formData, PART_CATEGORY_FIELDS);
  const parsed = PartCategorySchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const data = parsed.data;

  const all = await db.partCategory.findMany({ select: { id: true, parentId: true, name: true, sortOrder: true } });
  const before = id ? all.find((c) => c.id === id) : undefined;
  if (id && !before) return { message: "This category no longer exists.", values };
  if (data.parentId) {
    if (!all.some((c) => c.id === data.parentId)) return { errors: { parentId: ["Select an existing parent category."] }, values };
    if (id && !canMoveCategory(all, id, data.parentId)) {
      return { errors: { parentId: ["A category cannot be placed under itself or one of its subcategories."] }, values };
    }
  }

  const saved = id ? await db.partCategory.update({ where: { id }, data }) : await db.partCategory.create({ data });
  const snapshot = (c: { name: string; parentId: string | null; sortOrder: number }) => ({ name: c.name, parentId: c.parentId, sortOrder: c.sortOrder });
  await writeAudit({
    action: id ? "UPDATE" : "CREATE",
    entityType: "PartCategory",
    entityId: saved.id,
    actorId: actor.id,
    before: before ? snapshot(before) : undefined,
    after: snapshot(saved),
    ipAddress: await clientIp(),
  });

  revalidateAll();
  // "Save & add next": odmah prazna forma za sledeću kategoriju pod istim roditeljem.
  if (formData.get("next") === "new") redirect(saved.parentId ? `/admin/part-categories/${saved.parentId}/new?saved=${saved.id}` : `/admin/part-categories/new?saved=${saved.id}`);
  redirect("/admin/part-categories");
}

/** Arhiviranje i vraćanje. Arhivirana kategorija se ne vidi na stranici "Svi delovi", ni njene podkategorije. */
export async function setPartCategoryStatus(id: string, status: RecordStatus): Promise<void> {
  const actor = await requireAdmin();
  const before = await db.partCategory.findUnique({ where: { id }, select: { status: true } });
  if (!before || before.status === status) return;
  await db.partCategory.update({ where: { id }, data: { status } });
  await writeAudit({
    action: status === "ARCHIVED" ? "ARCHIVE" : "UPDATE",
    entityType: "PartCategory",
    entityId: id,
    actorId: actor.id,
    before: { status: before.status },
    after: { status },
    ipAddress: await clientIp(),
  });
  revalidateAll();
}

/** Brisanje, samo za kategoriju bez podkategorija i bez delova. Kategorija koja se koristi se arhivira. */
export async function deletePartCategory(id: string): Promise<{ error?: string }> {
  const actor = await requireAdmin();
  const category = await db.partCategory.findUnique({
    where: { id },
    select: { name: true, parentId: true, _count: { select: { children: true, parts: true } } },
  });
  if (!category) redirect("/admin/part-categories");
  const t = await getT();
  if (category._count.parts > 0) {
    return {
      error: t("{name} still has {count}. Move them to another category first, or archive it.", {
        name: category.name,
        count: t.n(category._count.parts, "{n} parts"),
      }),
    };
  }
  if (category._count.children > 0) {
    return {
      error: t("{name} still has {count}. Delete or move them first, or archive it.", {
        name: category.name,
        count: t.n(category._count.children, "{n} subcategories"),
      }),
    };
  }
  await db.partCategory.delete({ where: { id } });
  await writeAudit({
    action: "DELETE",
    entityType: "PartCategory",
    entityId: id,
    actorId: actor.id,
    before: { name: category.name, parentId: category.parentId },
    ipAddress: await clientIp(),
  });
  revalidateAll();
  redirect("/admin/part-categories");
}

/** Pomera kategoriju za jedno mesto gore ili dole među kategorijama sa istim roditeljem. */
export async function movePartCategory(id: string, direction: MoveDirection): Promise<void> {
  const actor = await requireAdmin();
  const category = await db.partCategory.findUnique({ where: { id }, select: { parentId: true } });
  if (!category) return;
  const siblings = (
    await db.partCategory.findMany({ where: { parentId: category.parentId }, select: { id: true, name: true, sortOrder: true } })
  ).sort(byOrderThenName);
  const ids = moveInList(siblings.map((c) => c.id), id, direction);
  if (!ids) return;
  await db.$transaction(orderUpdates(siblings, ids).map(([categoryId, sortOrder]) => db.partCategory.update({ where: { id: categoryId }, data: { sortOrder } })));
  await writeAudit({ action: "UPDATE", entityType: "PartCategory", entityId: id, actorId: actor.id, after: { move: direction }, ipAddress: await clientIp() });
  revalidateAll();
}
