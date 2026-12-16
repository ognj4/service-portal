// Upiti za korisnički deo kataloga. Korisnik vidi samo objavljene uređaje aktivnih brendova
// i samo objavljene revizije. Svaka stranica pre ovih upita proverava prijavu (requireUser).
import "server-only";
import { contentDb as db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { codeSearchRank, productCountByCategory, searchRank, visibleCategoryIds } from "./browse";
import { serviceInfoVisibleTo } from "@/lib/service-info/service-info";
import { canSeeInternal, visibleVisibilities } from "@/lib/auth/roles";
import type { Role } from "@/generated/prisma/enums";

/** Uslov "uređaj se vidi korisniku". */
export const PUBLIC_PRODUCT: Prisma.ProductModelWhereInput = {
  publishStatus: "PUBLISHED",
  brand: { status: "ACTIVE" },
};

/** Uslov "dokument se vidi korisniku": objavljen, ima bar jednu verziju i vezan je za uređaj koji se vidi. */
export const PUBLIC_DOCUMENT: Prisma.DocumentWhereInput = {
  publishStatus: "PUBLISHED",
  versions: { some: {} },
  links: { some: { productModel: PUBLIC_PRODUCT } },
};

/** Dokument koji vidi korisnik sa ovom ulogom: PUBLIC_DOCUMENT, a interni samo zaposleni, serviseri i admini. */
export function documentVisibleTo(role: Role): Prisma.DocumentWhereInput {
  return { ...PUBLIC_DOCUMENT, visibility: { in: visibleVisibilities(role) } };
}

/** Podaci za karticu uređaja u listama: cover slika, a bez nje glavna slika iz galerije. */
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

/** Brendovi za početnu: aktivni, sa bar jednim objavljenim uređajem. */
export function publicBrands() {
  return db.brand.findMany({
    where: { status: "ACTIVE", products: { some: { publishStatus: "PUBLISHED" } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true, description: true, logoFileId: true },
  });
}

/** Brend sa kategorijama i skupom kategorija koje se vide (imaju objavljene uređaje). */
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

/** Objavljeni uređaji direktno u kategoriji, redom koji je admin zadao (pa po nazivu). */
export async function productsInCategory(categoryId: string) {
  const links = await db.productCategoryLink.findMany({
    where: { categoryId, productModel: PUBLIC_PRODUCT },
    orderBy: [{ sortOrder: "asc" }, { productModel: { name: "asc" } }],
    select: { productModel: { select: PRODUCT_CARD } },
  });
  return links.map((l) => l.productModel);
}

/** Pretraga po nazivu, oznaci modela, šifri artikla i EAN kodu. Tačna šifra prva. */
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
 * Pretraga rezervnih delova po šifri, OEM šifri i nazivu (bez arhiviranih). Tačna šifra prva.
 * Običan korisnik ne vidi OEM šifre: ne traži se po njima i ne vraćaju se.
 */
export async function searchParts(query: string, role: Role, limit = 50) {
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

/** Pretraga dokumenata po naslovu: uz svaki dokument prvi uređaji na koje se odnosi. */
export async function searchDocuments(query: string, role: Role, limit = 50) {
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

/** Pretraga servisnih informacija po broju i naslovu, novije prve. */
export function searchServiceInfo(query: string, role: Role, limit = 50) {
  const q = query.trim();
  if (!q) return Promise.resolve([]);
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
 * Podaci za filtere po specifikaciji: polja označena "Za filtriranje" iz kategorije
 * i kategorija iznad nje (redom od vrha), i vrednosti tih polja za date uređaje.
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
