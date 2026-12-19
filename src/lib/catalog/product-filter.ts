// Filter for the admin device list (brand, status, search). The page and the bulk actions use
// the same filter, so "all matching the filter" is exactly what the admin sees in the list.
import type { Prisma } from "@/generated/prisma/client";
import type { PublishStatus } from "@/generated/prisma/enums";

export type ProductListFilter = { brandId?: string; status?: PublishStatus; q?: string };

const STATUSES: readonly PublishStatus[] = ["DRAFT", "PUBLISHED", "ARCHIVED"];

export function isPublishStatus(value: unknown): value is PublishStatus {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

/** Clean up a filter from the URL or the client: unknown status is ignored, search up to 100 characters. */
export function normalizeProductFilter(input: { brandId?: unknown; status?: unknown; q?: unknown }): ProductListFilter {
  const brandId = typeof input.brandId === "string" ? input.brandId.trim() : "";
  const q = typeof input.q === "string" ? input.q.trim().slice(0, 100) : "";
  return {
    ...(brandId ? { brandId } : {}),
    ...(isPublishStatus(input.status) ? { status: input.status } : {}),
    ...(q ? { q } : {}),
  };
}

export function productListWhere(filter: ProductListFilter): Prisma.ProductModelWhereInput {
  return {
    ...(filter.brandId ? { brandId: filter.brandId } : {}),
    ...(filter.status ? { publishStatus: filter.status } : {}),
    ...(filter.q
      ? {
          OR: [
            { name: { contains: filter.q, mode: "insensitive" } },
            { modelDesignation: { contains: filter.q, mode: "insensitive" } },
            { articleNumber: { contains: filter.q, mode: "insensitive" } },
            { ean: { contains: filter.q } },
          ],
        }
      : {}),
  };
}
