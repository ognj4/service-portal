"use server";
// Server Actions za slajdove na početnoj strani: čuvanje (novi ili izmena) i brisanje.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { releaseFile } from "@/lib/storage/files";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { HOME_SLIDE_FIELDS, HomeSlideSchema } from "@/lib/slides/slides";

/** Novi slajd (bez id) ili izmena postojećeg. Novi slajd vodi na svoju stranu, gde se dodaje slika. */
export async function saveHomeSlide(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const values = formValues(formData, HOME_SLIDE_FIELDS);
  const parsed = HomeSlideSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const before = id ? await db.homeSlide.findUnique({ where: { id } }) : null;
  if (id && !before) return { message: "This slide no longer exists.", values };

  const slide = id
    ? await db.homeSlide.update({ where: { id }, data: parsed.data })
    : await db.homeSlide.create({ data: parsed.data });

  await writeAudit({
    action: id ? "UPDATE" : "CREATE",
    entityType: "HomeSlide",
    entityId: slide.id,
    actorId: actor.id,
    before: before ? { title: before.title, linkUrl: before.linkUrl, status: before.status } : undefined,
    after: { title: slide.title, linkUrl: slide.linkUrl, status: slide.status },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/slides");
  revalidatePath("/");
  revalidatePath("/news");
  revalidatePath(`/news/${slide.id}`);
  if (!id) redirect(`/admin/slides/${slide.id}`);
  revalidatePath(`/admin/slides/${slide.id}`);
  return { success: true, message: "Saved.", values };
}

export async function deleteHomeSlide(id: string): Promise<{ error?: string }> {
  const actor = await requireAdmin();
  const slide = await db.homeSlide.findUnique({
    where: { id },
    select: { title: true, imageFileId: true, images: { select: { fileId: true } } },
  });
  if (!slide) redirect("/admin/slides");

  // Slike galerije se brišu zajedno sa novošću (onDelete: Cascade); fajlove oslobađamo posle.
  await db.homeSlide.delete({ where: { id } });
  for (const fileId of new Set([slide.imageFileId, ...slide.images.map((i) => i.fileId)])) {
    if (fileId) await releaseFile(fileId);
  }
  await writeAudit({
    action: "DELETE",
    entityType: "HomeSlide",
    entityId: id,
    actorId: actor.id,
    before: { title: slide.title },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/slides");
  revalidatePath("/");
  revalidatePath("/news");
  revalidatePath(`/news/${id}`);
  redirect("/admin/slides");
}
