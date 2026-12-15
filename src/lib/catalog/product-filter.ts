// Filter liste uređaja u adminu (brend, status, pretraga). Isti filter koriste stranica i
// masovne akcije, da "svi koji odgovaraju filteru" budu tačno oni koje admin vidi u listi.
import type { Prisma } from "@/generated/prisma/client";
import type { PublishStatus } from "@/generated/prisma/enums";

export type ProductListFilter = { brandId?: string; status?: PublishStatus; q?: string };

const STATUSES: readonly PublishStatus[] = ["DRAFT", "PUBLISHED", "ARCHIVED"];

export function isPublishStatus(value: unknown): value is PublishStatus {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

/** Očisti filter koji stiže iz URL-a ili od klijenta: nepoznat status se ignoriše, pretraga do 100 znakova. */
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
