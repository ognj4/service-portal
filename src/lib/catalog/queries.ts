// Upiti za korisnički deo kataloga. Korisnik vidi samo objavljene uređaje aktivnih brendova
// i samo objavljene revizije. Svaka stranica pre ovih upita proverava prijavu (requireUser).
import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { codeSearchRank, searchRank, visibleCategoryIds } from "./browse";

/** Uslov "uređaj se vidi korisniku". */
export const PUBLIC_PRODUCT: Prisma.ProductModelWhereInput = {
  publishStatus: "PUBLISHED",
  brand: { status: "ACTIVE" },
};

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
      select: { categoryId: true },
    }),
  ]);
  const visible = visibleCategoryIds(
    categories,
    links.map((l) => l.categoryId),
  );
  return { brand, categories, visible };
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
      OR: [{ name: contains }, { modelDesignation: contains }, { articleNumber: contains }, { ean: contains }],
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

/** Pretraga rezervnih delova po šifri, OEM šifri i nazivu (bez arhiviranih). Tačna šifra prva. */
export async function searchParts(query: string, limit = 50) {
  const q = query.trim();
  if (!q) return [];
  const contains = { contains: q, mode: "insensitive" } as const;
  const parts = await db.sparePart.findMany({
    where: {
      status: { not: "ARCHIVED" },
      OR: [{ partNumber: contains }, { oemPartNumber: contains }, { name: contains }],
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
    .map((part) => ({ part, rank: codeSearchRank([part.partNumber, part.oemPartNumber], part.name, q) }))
    .sort((a, b) => a.rank - b.rank || a.part.partNumber.localeCompare(b.part.partNumber))
    .slice(0, limit)
    .map((r) => r.part);
}
