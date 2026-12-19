// Finding devices and parts by their readable link (see links.ts) and slugs for new records.
import "server-only";
import { cache } from "react";
import { permanentRedirect } from "next/navigation";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { assignSlugs, linkKeyCandidates, linkName, pickLinkMatch, queryString, slugBase } from "./links";

export const PRODUCT_LINK = { id: true, slug: true, name: true, brand: { select: { slug: true } } } as const;
export const PART_LINK = { id: true, slug: true, name: true } as const;

/** Device by link; old links with the database ID still work. */
export const findProductByLink = cache(async (param: string) => {
  const keys = linkKeyCandidates(param);
  const items = keys.length ? await db.productModel.findMany({ where: { slug: { in: keys } }, select: PRODUCT_LINK }) : [];
  return pickLinkMatch(param, items) ?? (await db.productModel.findUnique({ where: { id: param }, select: PRODUCT_LINK }));
});

/** Part by link; old links with the database ID still work. */
export const findPartByLink = cache(async (param: string) => {
  const keys = linkKeyCandidates(param);
  const items = keys.length ? await db.sparePart.findMany({ where: { slug: { in: keys } }, select: PART_LINK }) : [];
  return pickLinkMatch(param, items) ?? (await db.sparePart.findUnique({ where: { id: param }, select: PART_LINK }));
});

/** An old or outdated link (ID, changed name or brand) permanently redirects to the current one. */
export function redirectToCurrentLink(
  base: "/products" | "/parts",
  param: string,
  item: Parameters<typeof linkName>[0],
  searchParams: Record<string, string | string[] | undefined>,
) {
  const current = linkName(item);
  if (param !== current) permanentRedirect(`${base}/${current}${queryString(searchParams)}`);
}

type Client = Pick<Prisma.TransactionClient, "productModel" | "sparePart">;

async function freeSlugs(codes: string[], existing: (bases: string[]) => Promise<{ slug: string }[]>) {
  const bases = codes.map(slugBase);
  const unique = [...new Set(bases)];
  const taken = new Set<string>();
  for (let i = 0; i < unique.length; i += 500) {
    for (const row of await existing(unique.slice(i, i + 500))) taken.add(row.slug);
  }
  return assignSlugs(bases, taken);
}

const startsWithAny = (bases: string[]) => bases.map((base) => ({ slug: { startsWith: base } }));

/** Slugs for article numbers (new device or changed number; exceptId is the device being edited). */
export function productSlugs(client: Client, articleNumbers: string[], exceptId?: string) {
  return freeSlugs(articleNumbers, (bases) =>
    client.productModel.findMany({
      where: { OR: startsWithAny(bases), ...(exceptId ? { NOT: { id: exceptId } } : {}) },
      select: { slug: true },
    }),
  );
}

/** Slugs for part numbers (new part or changed number; exceptId is the part being edited). */
export function partSlugs(client: Client, partNumbers: string[], exceptId?: string) {
  return freeSlugs(partNumbers, (bases) =>
    client.sparePart.findMany({
      where: { OR: startsWithAny(bases), ...(exceptId ? { NOT: { id: exceptId } } : {}) },
      select: { slug: true },
    }),
  );
}
