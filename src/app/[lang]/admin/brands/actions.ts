"use server";
// Server Actions for brands: save (new or edit) and archive.
// Each action calls requireAdmin itself: anyone who knows a Server Action's ID can call it.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { getT } from "@/lib/i18n/server";
import { clientIp } from "@/lib/auth/session";
import { releaseFile } from "@/lib/storage/files";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { BRAND_FIELDS, BrandSchema } from "@/lib/catalog/validation";
import { byOrderThenName, moveInList, orderUpdates, type MoveDirection } from "@/lib/catalog/ordering";
import type { RecordStatus } from "@/generated/prisma/enums";

export async function saveBrand(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "") || null;
  const values = formValues(formData, BRAND_FIELDS);

  const parsed = BrandSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const data = parsed.data;

  const before = id ? await db.brand.findUnique({ where: { id } }) : null;
  if (id && !before) return { message: "This brand no longer exists.", values };

  const taken = await db.brand.findFirst({
    where: { slug: data.slug, ...(id ? { NOT: { id } } : {}) },
    select: { id: true },
  });
  if (taken) return { errors: { slug: ["Another brand already uses this address."] }, values };

  const brand = id
    ? await db.brand.update({ where: { id }, data })
    : await db.brand.create({ data });

  await writeAudit({
    action: id ? "UPDATE" : "CREATE",
    entityType: "Brand",
    entityId: brand.id,
    actorId: actor.id,
    before: before ? { name: before.name, slug: before.slug, sortOrder: before.sortOrder } : undefined,
    after: { name: brand.name, slug: brand.slug, sortOrder: brand.sortOrder },
    ipAddress: await clientIp(),
  });

  revalidatePath("/admin/brands");
  redirect("/admin/brands");
}

/** Archive and restore. A brand is never deleted, because models point to it. */
export async function setBrandStatus(id: string, status: RecordStatus): Promise<void> {
  const actor = await requireAdmin();
  const before = await db.brand.findUnique({ where: { id }, select: { status: true } });
  if (!before || before.status === status) return;

  await db.brand.update({ where: { id }, data: { status } });
  await writeAudit({
    action: status === "ARCHIVED" ? "ARCHIVE" : "UPDATE",
    entityType: "Brand",
    entityId: id,
    actorId: actor.id,
    before: { status: before.status },
    after: { status },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/brands");
  revalidatePath(`/admin/brands/${id}`);
}

export type DeleteState = { error?: string };

/**
 * Real delete, only for a brand with no categories and no devices.
 * A brand that is in use is archived instead.
 */
export async function deleteBrand(id: string): Promise<DeleteState> {
  const actor = await requireAdmin();
  const brand = await db.brand.findUnique({
    where: { id },
    select: { id: true, name: true, slug: true, logoFileId: true, _count: { select: { categories: true, products: true } } },
  });
  if (!brand) redirect("/admin/brands");
  const t = await getT();
  if (brand._count.products > 0) {
    return {
      error: t("{name} still has {count}. Delete them first, or archive the brand.", {
        name: brand.name,
        count: t.n(brand._count.products, "{n} products"),
      }),
    };
  }
  if (brand._count.categories > 0) {
    return {
      error: t("{name} still has {count}. Delete or move them first, or archive the brand.", {
        name: brand.name,
        count: t.n(brand._count.categories, "{n} categories"),
      }),
    };
  }

  await db.brand.delete({ where: { id } });
  if (brand.logoFileId) await releaseFile(brand.logoFileId);
  await writeAudit({
    action: "DELETE",
    entityType: "Brand",
    entityId: id,
    actorId: actor.id,
    before: { name: brand.name, slug: brand.slug },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/brands");
  redirect("/admin/brands");
}

/** Moves a brand one place up or down (among brands with the same status). */
export async function moveBrand(id: string, direction: MoveDirection): Promise<void> {
  const actor = await requireAdmin();
  const brand = await db.brand.findUnique({ where: { id }, select: { status: true } });
  if (!brand) return;
  const siblings = (await db.brand.findMany({ where: { status: brand.status }, select: { id: true, name: true, sortOrder: true } })).sort(byOrderThenName);
  const ids = moveInList(siblings.map((b) => b.id), id, direction);
  if (!ids) return;
  await db.$transaction(orderUpdates(siblings, ids).map(([brandId, sortOrder]) => db.brand.update({ where: { id: brandId }, data: { sortOrder } })));
  await writeAudit({ action: "UPDATE", entityType: "Brand", entityId: id, actorId: actor.id, after: { move: direction }, ipAddress: await clientIp() });
  revalidatePath("/admin/brands");
  revalidatePath("/", "layout");
}
