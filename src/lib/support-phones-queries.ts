// Support phone numbers from the database (Admin → Support phones).
import "server-only";
import { db } from "@/lib/db";
import type { SupportPhone } from "./support-phones";

/** Countries that have a number (in the admin's order), then the international number if there is one. */
export async function supportPhones(): Promise<SupportPhone[]> {
  const [countries, settings] = await Promise.all([
    db.country.findMany({
      where: { supportPhone: { not: null } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { code: true, supportPhone: true },
    }),
    db.homeSettings.findUnique({ where: { id: "home" }, select: { supportPhone: true } }),
  ]);
  const list: SupportPhone[] = countries
    .filter((c) => c.supportPhone?.trim())
    .map((c) => ({ country: c.code.toUpperCase(), phone: c.supportPhone!.trim() }));
  const international = settings?.supportPhone?.trim();
  if (international) list.push({ country: null, phone: international });
  return list;
}
