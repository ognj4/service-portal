// Queries for the public catalog. Only published devices of active brands and only
// published revisions are shown. Pages get the viewer (getViewer) first and pass the role in.
import "server-only";
import { contentDb as db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { codeSearchRank, productCountByCategory, searchRank, visibleCategoryIds } from "./browse";
import { serviceInfoVisibleTo } from "@/lib/service-info/service-info";
import { canSeeInternal, canSeeServiceInfo, visibleVisibilities, type ViewerRole } from "@/lib/auth/roles";

/** Condition for "device is visible". */
export const PUBLIC_PRODUCT: Prisma.ProductModelWhereInput = {
  publishStatus: "PUBLISHED",
  brand: { status: "ACTIVE" },
};

/** Condition for "document is visible": published, has at least one version and is linked to a visible device. */
export const PUBLIC_DOCUMENT: Prisma.DocumentWhereInput = {
  publishStatus: "PUBLISHED",
  versions: { some: {} },
  links: { some: { productModel: PUBLIC_PRODUCT } },
};

/** Documents a viewer with this role can see: PUBLIC for everyone, INTERNAL only for employees, technicians and admins. */
export function documentVisibleTo(role: ViewerRole): Prisma.DocumentWhereInput {
  return { ...PUBLIC_DOCUMENT, visibility: { in: visibleVisibilities(role) } };
}

/** Data for a device card in lists: the cover image, or the main gallery image if there is none. */
export const PRODUCT_CARD = {
  id: true,
  slug: true,
  name: true,
  modelDesignation: true,
  articleNumber: true,
  ean: true,
  lifecycleStatus: true,
  coverFileId: true,
  brand: { select: { name: true, slug: true } },
  images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1, select: { fileId: true, alt: true } },
} satisfies Prisma.ProductModelSelect;

export type ProductCardData = Prisma.ProductModelGetPayload<{ select: typeof PRODUCT_CARD }>;

/** Brands for the home page: active, with at least one published device. */
export function publicBrands() {
  return db.brand.findMany({
    where: { status: "ACTIVE", products: { some: { publishStatus: "PUBLISHED" } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true, description: true, logoFileId: true },
  });
}

/** A brand with its categories and the set of visible categories (ones with published devices). */
export async function brandCatalog(slug: string) {
  const brand = await db.brand.findFirst({
    where: { slug, status: "ACTIVE" },
    select: { id: true, name: true, slug: true, description: true, logoFileId: true },
  });
  if (!brand) return null;
  const [categories, links] = await Promise.all([
    db.category.findMany({
      where: { brandId: brand.id },
      select: {
        id: true,
        parentId: true,
        slug: true,
        name: true,
        description: true,
        sortOrder: true,
        status: true,
        imageFileId: true,
      },
    }),
    db.productCategoryLink.findMany({
      where: { productModel: { ...PUBLIC_PRODUCT, brandId: brand.id } },
      select: { categoryId: true, productModelId: true },
    }),
  ]);
  const visible = visibleCategoryIds(
    categories,
    links.map((l) => l.categoryId),
  );
  const productCounts = productCountByCategory(categories, links);
  return { brand, categories, visible, productCounts };
}

/** Published devices directly in a category, in the order the admin set (then by name). */
export async function productsInCategory(categoryId: string) {
  const links = await db.productCategoryLink.findMany({
    where: { categoryId, productModel: PUBLIC_PRODUCT },
    orderBy: [{ sortOrder: "asc" }, { productModel: { name: "asc" } }],
    select: { productModel: { select: PRODUCT_CARD } },
  });
  return links.map((l) => l.productModel);
}

/** Search by name, model, item code and EAN. Exact code first. */
export async function searchProducts(query: string, limit = 50) {
  const q = query.trim();
  if (!q) return [];
  const contains = { contains: q, mode: "insensitive" } as const;
  const products = await db.productModel.findMany({
    where: {
      ...PUBLIC_PRODUCT,
      OR: [{ name: contains }, { nameEn: contains }, { nameSl: contains }, { modelDesignation: contains }, { articleNumber: contains }, { ean: contains }],
    },
    select: PRODUCT_CARD,
    take: 200,
  });
  return products
    .map((p) => ({ product: p, rank: searchRank(p, q) }))
    .sort((a, b) => a.rank - b.rank || a.product.name.localeCompare(b.product.name))
    .slice(0, limit)
    .map((r) => r.product);
}

/**
 * Search spare parts by part number, OEM number and name (not archived). Exact part number first.
 * Regular users and visitors don't see OEM numbers: we don't search by them or return them.
 */
export async function searchParts(query: string, role: ViewerRole, limit = 50) {
  const q = query.trim();
  if (!q) return [];
  const showOem = canSeeInternal(role);
  const contains = { contains: q, mode: "insensitive" } as const;
  const parts = await db.sparePart.findMany({
    where: {
      status: { not: "ARCHIVED" },
      OR: [{ partNumber: contains }, ...(showOem ? [{ oemPartNumber: contains }] : []), { name: contains }, { nameEn: contains }, { nameSl: contains }],
    },
    select: {
      id: true,
      slug: true,
      partNumber: true,
      name: true,
      oemPartNumber: true,
      status: true,
      imageFileId: true,
      replacedBy: { select: { id: true, slug: true, partNumber: true, name: true, status: true } },
    },
    take: 200,
  });
  return parts
    .map((part) => ({ ...part, oemPartNumber: showOem ? part.oemPartNumber : null }))
    .map((part) => ({ part, rank: codeSearchRank([part.partNumber, part.oemPartNumber], part.name, q) }))
    .sort((a, b) => a.rank - b.rank || a.part.partNumber.localeCompare(b.part.partNumber))
    .slice(0, limit)
    .map((r) => r.part);
}

/** Search documents by title, with the first few devices each document belongs to. */
export async function searchDocuments(query: string, role: ViewerRole, limit = 50) {
  const q = query.trim();
  if (!q) return [];
  const documents = await db.document.findMany({
    where: { ...documentVisibleTo(role), OR: [{ title: { contains: q, mode: "insensitive" } }, { titleEn: { contains: q, mode: "insensitive" } }, { titleSl: { contains: q, mode: "insensitive" } }] },
    select: {
      id: true,
      title: true,
      languages: true,
      type: { select: { name: true } },
      links: {
        where: { productModel: PUBLIC_PRODUCT },
        orderBy: { productModel: { name: "asc" } },
        take: 4,
        select: { productModel: { select: { id: true, name: true, slug: true, brand: { select: { slug: true } } } } },
      },
    },
    take: 200,
  });
  const lower = q.toLowerCase();
  return documents
    .map((document) => ({ document, rank: document.title.toLowerCase().startsWith(lower) ? 0 : 1 }))
    .sort((a, b) => a.rank - b.rank || a.document.title.localeCompare(b.document.title))
    .slice(0, limit)
    .map((r) => r.document);
}

/** Search service info by number and title, newest first. */
export function searchServiceInfo(query: string, role: ViewerRole, limit = 50) {
  const q = query.trim();
  if (!q || !canSeeServiceInfo(role)) return Promise.resolve([]);
  const contains = { contains: q, mode: "insensitive" } as const;
  return db.serviceInfo.findMany({
    where: { AND: [serviceInfoVisibleTo(role), { OR: [{ number: contains }, { title: contains }, { titleEn: contains }, { titleSl: contains }] }] },
    orderBy: [{ issueDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    select: {
      id: true,
      number: true,
      title: true,
      type: true,
      issueDate: true,
      brand: { select: { name: true } },
      file: { select: { id: true, mimeType: true } },
    },
    take: limit,
  });
}

/**
 * Data for spec filters: fields marked "Use for filtering" from the category
 * and its parent categories (top first), and the values of those fields for the given devices.
 */
export async function specFilterData(categoryChain: string[], productIds: string[]) {
  const definitions = await db.attributeDefinition.findMany({
    where: { categoryId: { in: categoryChain }, filterable: true, dataType: { not: "TEXT" } },
    select: { id: true, categoryId: true, key: true, label: true, dataType: true, unit: true, options: true, sortOrder: true },
  });
  definitions.sort(
    (a, b) =>
      categoryChain.indexOf(a.categoryId) - categoryChain.indexOf(b.categoryId) ||
      a.sortOrder - b.sortOrder ||
      a.label.localeCompare(b.label),
  );
  const values =
    definitions.length > 0 && productIds.length > 0
      ? await db.attributeValue.findMany({
          where: { attributeDefinitionId: { in: definitions.map((d) => d.id) }, productModelId: { in: productIds } },
          select: { productModelId: true, attributeDefinitionId: true, valueText: true, valueNumber: true, valueBoolean: true },
        })
      : [];
  return { definitions, values };
}
