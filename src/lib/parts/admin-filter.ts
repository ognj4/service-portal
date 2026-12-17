// Filter liste delova u adminu (status, pretraga, bez linka ka webshopu, bez "Compatible with"). Isti filter koriste
// stranica i masovne akcije, da "svi koji odgovaraju filteru" budu tačno oni koje admin vidi u listi.
import type { Prisma } from "@/generated/prisma/client";
import type { PartStatus } from "@/generated/prisma/enums";

export type PartAdminFilter = { status?: PartStatus; q?: string; links?: "missing"; compat?: "missing" };

const STATUSES: readonly PartStatus[] = ["ACTIVE", "DISCONTINUED", "ARCHIVED"];

export function isPartStatus(value: unknown): value is PartStatus {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

/** Očisti filter koji stiže iz URL-a ili od klijenta: nepoznate vrednosti se ignorišu, pretraga do 100 znakova. */
export function normalizePartFilter(input: { status?: unknown; q?: unknown; links?: unknown; compat?: unknown }): PartAdminFilter {
  const q = typeof input.q === "string" ? input.q.trim().slice(0, 100) : "";
  return {
    ...(isPartStatus(input.status) ? { status: input.status } : {}),
    ...(q ? { q } : {}),
    ...(input.links === "missing" ? { links: "missing" as const } : {}),
    ...(input.compat === "missing" ? { compat: "missing" as const } : {}),
  };
}

/** `activeShopIds`: aktivni webshopovi; "bez linka" znači bez linka na bar jednom od njih. */
export function partListWhere(filter: PartAdminFilter, activeShopIds: string[]): Prisma.SparePartWhereInput {
  const contains = { contains: filter.q ?? "", mode: "insensitive" } as const;
  const and: Prisma.SparePartWhereInput[] = [];
  if (filter.links === "missing" && activeShopIds.length > 0) {
    and.push({ OR: activeShopIds.map((webshopId) => ({ webshopLinks: { none: { webshopId } } })) });
  }
  if (filter.compat === "missing") and.push({ OR: [{ compatibleWith: null }, { compatibleWith: "" }] });
  return {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.q ? { OR: [{ partNumber: contains }, { name: contains }, { oemPartNumber: contains }, { compatibleWith: contains }] } : {}),
    ...(and.length ? { AND: and } : {}),
  };
}
