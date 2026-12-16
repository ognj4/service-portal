"use server";
// Server Actions za webshopove (naziv, šablon adrese, zemlje) i linkove delova na njima.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { PART_WEBSHOP_LINK_FIELDS, PartWebshopLinkSchema, WEBSHOP_FIELDS, WebshopSchema } from "@/lib/webshops/webshops";

/** Novi webshop (bez id) ili izmena postojećeg. */
export async function saveWebshop(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const countryIds = formData.getAll("countryIds").map(String).filter(Boolean);
  const values = { ...formValues(formData, WEBSHOP_FIELDS), countryIds: countryIds.join(",") };
  const parsed = WebshopSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  if (countryIds.length === 0) return { errors: { countryIds: ["Select at least one country."] }, values };
  const countries = await db.country.findMany({ where: { id: { in: countryIds } }, select: { id: true } });

  const before = id ? await db.webshop.findUnique({ where: { id } }) : null;
  if (id && !before) return { message: "This webshop no longer exists.", values };
  const data = { ...parsed.data, countries: { set: countries } };
  const shop = id
    ? await db.webshop.update({ where: { id }, data })
    : await db.webshop.create({ data: { ...parsed.data, countries: { connect: countries } } });

  await writeAudit({
    action: id ? "UPDATE" : "CREATE",
    entityType: "Webshop",
    entityId: shop.id,
    actorId: actor.id,
    before: before ? { name: before.name, urlTemplate: before.urlTemplate, status: before.status } : undefined,
    after: { name: shop.name, urlTemplate: shop.urlTemplate, status: shop.status, countryIds },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/webshops");
  return id ? { success: true, message: "Saved.", values } : { success: true, message: `${shop.name} added.` };
}

/** Brisanje webshopa zajedno sa linkovima delova na njemu. */
export async function deleteWebshop(id: string): Promise<void> {
  const actor = await requireAdmin();
  const shop = await db.webshop.findUnique({ where: { id }, select: { name: true } });
  if (!shop) return;
  await db.webshop.delete({ where: { id } });
  await writeAudit({ action: "DELETE", entityType: "Webshop", entityId: id, actorId: actor.id, before: shop, ipAddress: await clientIp() });
  revalidatePath("/admin/webshops");
}

/** Upisuje ili menja link dela na jednom webshopu. */
export async function savePartWebshopLink(
  partId: string,
  webshopId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireAdmin();
  const values = formValues(formData, PART_WEBSHOP_LINK_FIELDS);
  const parsed = PartWebshopLinkSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const [part, shop] = await Promise.all([
    db.sparePart.findUnique({ where: { id: partId }, select: { id: true } }),
    db.webshop.findUnique({ where: { id: webshopId }, select: { id: true } }),
  ]);
  if (!part || !shop) return { message: "This part or webshop no longer exists.", values };

  const key = { partId_webshopId: { partId, webshopId } };
  const before = await db.partWebshopLink.findUnique({ where: key });
  await db.partWebshopLink.upsert({ where: key, create: { partId, webshopId, ...parsed.data }, update: parsed.data });
  await writeAudit({
    action: before ? "UPDATE" : "CREATE",
    entityType: "PartWebshopLink",
    entityId: `${partId}:${webshopId}`,
    actorId: actor.id,
    before: before ? { articleCode: before.articleCode, url: before.url, externalId: before.externalId } : undefined,
    after: parsed.data,
    ipAddress: await clientIp(),
  });
  revalidatePath(`/admin/parts/${partId}`);
  return { success: true, message: "Saved.", values };
}

export async function removePartWebshopLink(partId: string, webshopId: string): Promise<void> {
  const actor = await requireAdmin();
  const deleted = await db.partWebshopLink.deleteMany({ where: { partId, webshopId } });
  if (deleted.count === 0) return;
  await writeAudit({
    action: "DELETE",
    entityType: "PartWebshopLink",
    entityId: `${partId}:${webshopId}`,
    actorId: actor.id,
    ipAddress: await clientIp(),
  });
  revalidatePath(`/admin/parts/${partId}`);
}
