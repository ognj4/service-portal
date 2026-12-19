// Queries for search suggestions (see suggest.ts). Same visibility rules as search:
// only published devices of active brands, published documents linked to such a device,
// published service info and parts that are not archived. Internal documents, internal
// service info and OEM numbers are only for employees, technicians and admins.
// Speed: two small queries per type (starts with + contains), then ranking in memory.
import "server-only";
import { contentDb as db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { codeSearchRank, searchRank } from "./browse";
import { partPath, productPath } from "./links";
import { PRODUCT_CARD, PUBLIC_PRODUCT, documentVisibleTo } from "./queries";
import { SERVICE_INFO_TYPE_LABELS, serviceInfoVisibleTo } from "@/lib/service-info/service-info";
import { canSeeInternal, canSeeServiceInfo, type ViewerRole } from "@/lib/auth/roles";
import { fitsLabel, uniqueById, type SuggestScope, type Suggestion } from "./suggest";
import { getT } from "@/lib/i18n/server";
import type { Translator } from "@/lib/i18n/translate";

// How many "contains" rows get ranked. Exact and prefix matches come from a separate query,
// so they aren't lost even when a two-letter query hits thousands of parts.
const CONTAINS_TAKE = 40;

const LIMITS: Record<SuggestScope, { products: number; documents: number; serviceInfo: number; parts: number }> = {
  all: { products: 4, documents: 3, serviceInfo: 2, parts: 3 },
  parts: { products: 0, documents: 0, serviceInfo: 0, parts: 8 },
};

export async function suggest(query: string, scope: SuggestScope, role: ViewerRole): Promise<Suggestion[]> {
  const limits = LIMITS[scope];
  const t = await getT();
  const [products, documents, serviceInfo, parts] = await Promise.all([
    limits.products ? suggestProducts(query, limits.products) : [],
    limits.documents ? suggestDocuments(query, limits.documents, role, t) : [],
    limits.serviceInfo && canSeeServiceInfo(role) ? suggestServiceInfo(query, limits.serviceInfo, role, t) : [],
    limits.parts ? suggestParts(query, limits.parts, role, t) : [],
  ]);
  return [...products, ...documents, ...serviceInfo, ...parts];
}

async function suggestProducts(q: string, limit: number): Promise<Suggestion[]> {
  const starts = { startsWith: q, mode: "insensitive" } as const;
  const contains = { contains: q, mode: "insensitive" } as const;
  const find = (where: Prisma.ProductModelWhereInput, take: number) =>
    db.productModel.findMany({ where: { ...PUBLIC_PRODUCT, ...where }, select: PRODUCT_CARD, take });
  const [prefix, other] = await Promise.all([
    find({ OR: [{ articleNumber: starts }, { modelDesignation: starts }, { ean: starts }, { name: starts }, { nameEn: starts }, { nameSl: starts }] }, limit),
    find({ OR: [{ name: contains }, { nameEn: contains }, { nameSl: contains }, { modelDesignation: contains }, { articleNumber: contains }, { ean: contains }] }, CONTAINS_TAKE),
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

// For a document: the first devices it belongs to (the link goes to the first one's documents), +1 to know there are more.
const DOCUMENT_PRODUCTS_TAKE = 3;

async function suggestDocuments(q: string, limit: number, role: ViewerRole, t: Translator): Promise<Suggestion[]> {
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
        take: DOCUMENT_PRODUCTS_TAKE,
        select: { productModel: { select: { name: true, slug: true, brand: { select: { slug: true } } } } },
      },
    },
    take: CONTAINS_TAKE,
  });
  const lower = q.toLowerCase();
  return documents
    .filter((d) => d.links.length > 0)
    .map((document) => ({ document, rank: document.title.toLowerCase().startsWith(lower) ? 0 : 1 }))
    .sort((a, b) => a.rank - b.rank || a.document.title.localeCompare(b.document.title))
    .slice(0, limit)
    .map(({ document }) => {
      const products = document.links.map((l) => l.productModel);
      const languages = document.languages.map((l) => l.toUpperCase()).join(", ");
      return {
        kind: "document",
        href: `${productPath(products[0])}#documents`,
        title: document.title,
        code: languages ? `${document.type.name} · ${languages}` : document.type.name,
        detail: fitsLabel(products.map((p) => p.name), products.length === DOCUMENT_PRODUCTS_TAKE, t("For"), t("more")),
        imageFileId: null,
      };
    });
}

async function suggestServiceInfo(q: string, limit: number, role: ViewerRole, t: Translator): Promise<Suggestion[]> {
  const contains = { contains: q, mode: "insensitive" } as const;
  const items = await db.serviceInfo.findMany({
    where: { AND: [serviceInfoVisibleTo(role), { OR: [{ number: contains }, { title: contains }, { titleEn: contains }, { titleSl: contains }] }] },
    orderBy: [{ issueDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    select: { id: true, number: true, title: true, type: true, brand: { select: { name: true } } },
    take: CONTAINS_TAKE,
  });
  const lower = q.toLowerCase();
  const rank = (item: (typeof items)[number]) =>
    item.number.toLowerCase() === lower ? 0 : item.number.toLowerCase().startsWith(lower) ? 1 : item.title.toLowerCase().startsWith(lower) ? 2 : 3;
  return items
    .map((item, index) => ({ item, rank: rank(item), index }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, limit)
    .map(({ item }) => ({
      kind: "service-info",
      href: `/service-info/${item.id}`,
      title: item.title,
      code: item.number,
      detail: [t(SERVICE_INFO_TYPE_LABELS[item.type]), item.brand?.name].filter(Boolean).join(" · ") || null,
      imageFileId: null,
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

// A suggestion row only needs the first few machines; +1 to know there are more.
const FITS_TAKE = 3;

async function suggestParts(q: string, limit: number, role: ViewerRole, t: Translator): Promise<Suggestion[]> {
  const starts = { startsWith: q, mode: "insensitive" } as const;
  const contains = { contains: q, mode: "insensitive" } as const;
  // Regular users and visitors don't see OEM numbers: we don't search by them or show them.
  const showOem = canSeeInternal(role);
  const find = (where: Prisma.SparePartWhereInput, take: number) =>
    db.sparePart.findMany({ where: { status: { not: "ARCHIVED" }, ...where }, select: PART_FIELDS, take });
  const [prefix, other] = await Promise.all([
    find({ OR: [{ partNumber: starts }, ...(showOem ? [{ oemPartNumber: starts }] : []), { name: starts }, { nameEn: starts }, { nameSl: starts }] }, limit),
    find({ OR: [{ partNumber: contains }, ...(showOem ? [{ oemPartNumber: contains }] : []), { name: contains }, { nameEn: contains }, { nameSl: contains }, { compatibleWith: contains }] }, CONTAINS_TAKE),
  ]);
  const top = uniqueById(prefix, other)
    .map((part) => ({ ...part, oemPartNumber: showOem ? part.oemPartNumber : null }))
    .map((part) => ({ part, rank: codeSearchRank([part.partNumber, part.oemPartNumber], part.name, q) }))
    .sort((a, b) => a.rank - b.rank || a.part.partNumber.localeCompare(b.part.partNumber))
    .slice(0, limit)
    .map((r) => r.part);
  if (top.length === 0) return [];

  // Machines the part fits, only for the parts being shown.
  const publicUse = { productModel: PUBLIC_PRODUCT };
  const machine = { productModel: { select: { name: true } } } as const;
  const fits = await db.sparePart.findMany({
    where: { id: { in: top.map((p) => p.id) } },
    select: {
      id: true,
      compatibleWith: true,
      productParts: { where: publicUse, take: FITS_TAKE, orderBy: { productModel: { name: "asc" } }, select: machine },
    },
  });
  const fitsById = new Map(fits.map((f) => [f.id, f]));

  return top.map((part) => {
    const uses = fitsById.get(part.id);
    // Devices from the parts list; if there are none, the "Compatible with" text (shortened).
    let names = uses ? uses.productParts.map((u) => u.productModel.name) : [];
    if (names.length === 0 && uses?.compatibleWith) {
      const text = uses.compatibleWith.replace(/\s+/g, " ").trim();
      names = [text.length > 60 ? `${text.slice(0, 59)}…` : text];
    }
    const more = Boolean(uses && uses.productParts.length === FITS_TAKE);
    const fitsText = fitsLabel(names, more, t("Fits"), t("more"));
    const detail = [part.status === "DISCONTINUED" ? t("Discontinued") : null, fitsText].filter(Boolean).join(" · ");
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
