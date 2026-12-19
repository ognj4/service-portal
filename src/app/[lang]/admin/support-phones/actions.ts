"use server";
// Saves the support phone numbers shown in the header: one per country and an international one.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import type { FormState } from "@/lib/auth/validation";
import { isValidSupportPhone } from "@/lib/support-phones";

const INTERNATIONAL_FIELD = "international";

export async function saveSupportPhones(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const countries = await db.country.findMany({ select: { id: true, code: true, supportPhone: true } });
  const settings = await db.homeSettings.findUnique({ where: { id: "home" }, select: { supportPhone: true } });

  const read = (field: string) => String(formData.get(field) ?? "").trim().replace(/\s+/g, " ");
  const values: Record<string, string> = { [INTERNATIONAL_FIELD]: read(INTERNATIONAL_FIELD) };
  for (const country of countries) values[country.id] = read(country.id);

  const errors: Record<string, string[]> = {};
  for (const [field, value] of Object.entries(values)) {
    if (value && !isValidSupportPhone(value)) errors[field] = ["Enter a phone number: digits, spaces and + - / ( )."];
  }
  if (Object.keys(errors).length > 0) return { errors, values };

  const changed = countries.filter((c) => (c.supportPhone ?? "") !== values[c.id]);
  const international = values[INTERNATIONAL_FIELD] || null;
  await db.$transaction([
    ...changed.map((c) => db.country.update({ where: { id: c.id }, data: { supportPhone: values[c.id] || null } })),
    db.homeSettings.upsert({ where: { id: "home" }, create: { id: "home", supportPhone: international }, update: { supportPhone: international } }),
  ]);

  await writeAudit({
    action: "UPDATE",
    entityType: "SupportPhones",
    actorId: actor.id,
    before: { international: settings?.supportPhone ?? null, ...Object.fromEntries(changed.map((c) => [c.code, c.supportPhone])) },
    after: { international, ...Object.fromEntries(changed.map((c) => [c.code, values[c.id] || null])) },
    ipAddress: await clientIp(),
  });
  // The phone button is in the header of every page.
  revalidatePath("/", "layout");
  return { success: true, message: "Saved.", values };
}
