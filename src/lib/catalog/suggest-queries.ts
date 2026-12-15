// Upiti za predloge dok se kuca (vidi suggest.ts). Isti uslovi vidljivosti kao pretraga:
// samo objavljeni uređaji aktivnih brendova i delovi koji nisu arhivirani.
// Brzina: dva mala upita po vrsti (počinje upitom + sadrži upit), pa rangiranje u memoriji.
import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { codeSearchRank, searchRank } from "./browse";
import { partPath, productPath } from "./links";
import { PRODUCT_CARD, PUBLIC_PRODUCT } from "./queries";
import { fitsLabel, uniqueById, type SuggestScope, type Suggestion } from "./suggest";

// Koliko redova "sadrži" upita se rangira. Tačne i početne šifre dolaze posebnim upitom,
// pa ne ispadnu ni kad upit od dva slova pogodi hiljade delova.
const CONTAINS_TAKE = 40;

const LIMITS: Record<SuggestScope, { products: number; parts: number }> = {
  all: { products: 5, parts: 3 },
  parts: { products: 0, parts: 8 },
};

export async function suggest(query: string, scope: SuggestScope): Promise<Suggestion[]> {
  const limits = LIMITS[scope];
  const [products, parts] = await Promise.all([
    limits.products ? suggestProducts(query, limits.products) : [],
    limits.parts ? suggestParts(query, limits.parts) : [],
  ]);
  return [...products, ...parts];
}

async function suggestProducts(q: string, limit: number): Promise<Suggestion[]> {
  const starts = { startsWith: q, mode: "insensitive" } as const;
  const contains = { contains: q, mode: "insensitive" } as const;
  const find = (where: Prisma.ProductModelWhereInput, take: number) =>
    db.productModel.findMany({ where: { ...PUBLIC_PRODUCT, ...where }, select: PRODUCT_CARD, take });
  const [prefix, other] = await Promise.all([
    find({ OR: [{ articleNumber: starts }, { modelDesignation: starts }, { ean: starts }, { name: starts }] }, limit),
    find({ OR: [{ name: contains }, { modelDesignation: contains }, { articleNumber: contains }, { ean: contains }] }, CONTAINS_TAKE),
  ]);
  return uniqueById(prefix, other)
    .map((product) => ({ product, rank: searchRank(product, q) }))
    .sort((a, b) => a.rank - b.rank || a.product.name.localeCompare(b.product.name))
    .slice(0, limit)
    .map(({ product }) => ({
      kind: "product",
      href: productPath(product),
      title: product.name,
      code: `${product.brand.name} · ${product.articleNumber}`,
      detail: product.modelDesignation || null,
      imageFileId: product.coverFileId ?? product.images[0]?.fileId ?? null,
    }));
}

const PART_FIELDS = {
  id: true,
  slug: true,
  partNumber: true,
  oemPartNumber: true,
  name: true,
  status: true,
  imageFileId: true,
} satisfies Prisma.SparePartSelect;

// Za red predloga dovoljne su prve mašine; +1 da se zna da ih ima još.
const FITS_TAKE = 3;

async function suggestParts(q: string, limit: number): Promise<Suggestion[]> {
  const starts = { startsWith: q, mode: "insensitive" } as const;
  const contains = { contains: q, mode: "insensitive" } as const;
  const find = (where: Prisma.SparePartWhereInput, take: number) =>
    db.sparePart.findMany({ where: { status: { not: "ARCHIVED" }, ...where }, select: PART_FIELDS, take });
  const [prefix, other] = await Promise.all([
    find({ OR: [{ partNumber: starts }, { oemPartNumber: starts }, { name: starts }] }, limit),
    find({ OR: [{ partNumber: contains }, { oemPartNumber: contains }, { name: contains }] }, CONTAINS_TAKE),
  ]);
  const top = uniqueById(prefix, other)
    .map((part) => ({ part, rank: codeSearchRank([part.partNumber, part.oemPartNumber], part.name, q) }))
    .sort((a, b) => a.rank - b.rank || a.part.partNumber.localeCompare(b.part.partNumber))
    .slice(0, limit)
    .map((r) => r.part);
  if (top.length === 0) return [];

  // Mašine na koje deo odgovara, samo za delove koji se prikazuju.
  const publicUse = { productModel: PUBLIC_PRODUCT };
  const machine = { productModel: { select: { name: true } } } as const;
  const fits = await db.sparePart.findMany({
    where: { id: { in: top.map((p) => p.id) } },
    select: {
      id: true,
      productParts: { where: publicUse, take: FITS_TAKE, orderBy: { productModel: { name: "asc" } }, select: machine },
      compatibleProducts: { where: publicUse, take: FITS_TAKE, orderBy: { productModel: { name: "asc" } }, select: machine },
    },
  });
  const fitsById = new Map(fits.map((f) => [f.id, f]));

  return top.map((part) => {
    const uses = fitsById.get(part.id);
    const names = uses ? [...uses.productParts, ...uses.compatibleProducts].map((u) => u.productModel.name) : [];
    const more = Boolean(uses && (uses.productParts.length === FITS_TAKE || uses.compatibleProducts.length === FITS_TAKE));
    const fitsText = fitsLabel(names, more);
    const detail = [part.status === "DISCONTINUED" ? "Discontinued" : null, fitsText].filter(Boolean).join(" · ");
    return {
      kind: "part",
      href: partPath(part),
      title: part.name,
      code: part.oemPartNumber ? `${part.partNumber} · OEM ${part.oemPartNumber}` : part.partNumber,
      detail: detail || null,
      imageFileId: part.imageFileId,
    };
  });
}
