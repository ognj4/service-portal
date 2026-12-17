// Upiti za predloge dok se kuca (vidi suggest.ts). Isti uslovi vidljivosti kao pretraga:
// samo objavljeni uređaji aktivnih brendova, objavljeni dokumenti vezani za takav uređaj,
// objavljene servisne informacije i delovi koji nisu arhivirani. Interni dokumenti, interne
// servisne informacije i OEM šifre samo za zaposlene, servisere i admine.
// Brzina: dva mala upita po vrsti (počinje upitom + sadrži upit), pa rangiranje u memoriji.
import "server-only";
import { contentDb as db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { codeSearchRank, searchRank } from "./browse";
import { partPath, productPath } from "./links";
import { PRODUCT_CARD, PUBLIC_PRODUCT, documentVisibleTo } from "./queries";
import { SERVICE_INFO_TYPE_LABELS, serviceInfoVisibleTo } from "@/lib/service-info/service-info";
import { canSeeInternal } from "@/lib/auth/roles";
import type { Role } from "@/generated/prisma/enums";
import { fitsLabel, uniqueById, type SuggestScope, type Suggestion } from "./suggest";
import { getT } from "@/lib/i18n/server";
import type { Translator } from "@/lib/i18n/translate";

// Koliko redova "sadrži" upita se rangira. Tačne i početne šifre dolaze posebnim upitom,
// pa ne ispadnu ni kad upit od dva slova pogodi hiljade delova.
const CONTAINS_TAKE = 40;

const LIMITS: Record<SuggestScope, { products: number; documents: number; serviceInfo: number; parts: number }> = {
  all: { products: 4, documents: 3, serviceInfo: 2, parts: 3 },
  parts: { products: 0, documents: 0, serviceInfo: 0, parts: 8 },
};

export async function suggest(query: string, scope: SuggestScope, role: Role): Promise<Suggestion[]> {
  const limits = LIMITS[scope];
  const t = await getT();
  const [products, documents, serviceInfo, parts] = await Promise.all([
    limits.products ? suggestProducts(query, limits.products) : [],
    limits.documents ? suggestDocuments(query, limits.documents, role, t) : [],
    limits.serviceInfo ? suggestServiceInfo(query, limits.serviceInfo, role, t) : [],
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

// Za dokument: prvi uređaji na koje se odnosi (link vodi na dokumente prvog), +1 da se zna da ih ima još.
const DOCUMENT_PRODUCTS_TAKE = 3;

async function suggestDocuments(q: string, limit: number, role: Role, t: Translator): Promise<Suggestion[]> {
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

async function suggestServiceInfo(q: string, limit: number, role: Role, t: Translator): Promise<Suggestion[]> {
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

// Za red predloga dovoljne su prve mašine; +1 da se zna da ih ima još.
const FITS_TAKE = 3;

async function suggestParts(q: string, limit: number, role: Role, t: Translator): Promise<Suggestion[]> {
  const starts = { startsWith: q, mode: "insensitive" } as const;
  const contains = { contains: q, mode: "insensitive" } as const;
  // Običan korisnik ne vidi OEM šifre: ne traži se po njima i ne prikazuju se.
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

  // Mašine na koje deo odgovara, samo za delove koji se prikazuju.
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
    // Uređaji iz lista delova; ako ih nema, tekst "Compatible with" (skraćen).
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
