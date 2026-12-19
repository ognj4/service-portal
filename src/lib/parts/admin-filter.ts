// Filter for the admin parts list (status, search, no webshop link, no "Compatible with", part category). The page and the
// bulk actions use the same filter, so "all matching the filter" is exactly what the admin sees in the list.
import type { Prisma } from "@/generated/prisma/client";
import type { PartStatus } from "@/generated/prisma/enums";

/** category: part category ID (with subcategories) or "none" for parts without a category. */
export type PartAdminFilter = { status?: PartStatus; q?: string; links?: "missing"; compat?: "missing"; category?: string };

/** Filter value for parts without a category. */
export const NO_CATEGORY = "none";

const STATUSES: readonly PartStatus[] = ["ACTIVE", "DISCONTINUED", "ARCHIVED"];

export function isPartStatus(value: unknown): value is PartStatus {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

/** Clean up a filter from the URL or the client: unknown values are ignored, search up to 100 characters. */
export function normalizePartFilter(input: { status?: unknown; q?: unknown; links?: unknown; compat?: unknown; category?: unknown }): PartAdminFilter {
  const q = typeof input.q === "string" ? input.q.trim().slice(0, 100) : "";
  const category = typeof input.category === "string" ? input.category.trim().slice(0, 100) : "";
  return {
    ...(isPartStatus(input.status) ? { status: input.status } : {}),
    ...(q ? { q } : {}),
    ...(input.links === "missing" ? { links: "missing" as const } : {}),
    ...(input.compat === "missing" ? { compat: "missing" as const } : {}),
    ...(category ? { category } : {}),
  };
}

/**
 * `activeShopIds`: active webshops; "no link" means missing a link on at least one of them.
 * `categoryIds`: the selected category and all its subcategories (without it, only the selected category).
 */
export function partListWhere(filter: PartAdminFilter, activeShopIds: string[], categoryIds?: string[]): Prisma.SparePartWhereInput {
  const contains = { contains: filter.q ?? "", mode: "insensitive" } as const;
  const and: Prisma.SparePartWhereInput[] = [];
  if (filter.links === "missing" && activeShopIds.length > 0) {
    and.push({ OR: activeShopIds.map((webshopId) => ({ webshopLinks: { none: { webshopId } } })) });
  }
  if (filter.compat === "missing") and.push({ OR: [{ compatibleWith: null }, { compatibleWith: "" }] });
  if (filter.category === NO_CATEGORY) and.push({ partCategoryId: null });
  else if (filter.category) and.push({ partCategoryId: { in: categoryIds ?? [filter.category] } });
  return {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.q ? { OR: [{ partNumber: contains }, { name: contains }, { oemPartNumber: contains }, { compatibleWith: contains }] } : {}),
    ...(and.length ? { AND: and } : {}),
  };
}
