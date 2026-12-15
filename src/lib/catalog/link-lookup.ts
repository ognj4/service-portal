// Pronalaženje uređaja i dela po čitljivom linku (vidi links.ts) i slugovi za nove zapise.
import "server-only";
import { cache } from "react";
import { permanentRedirect } from "next/navigation";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { assignSlugs, linkKeyCandidates, linkName, pickLinkMatch, queryString, slugBase } from "./links";

export const PRODUCT_LINK = { id: true, slug: true, name: true, brand: { select: { slug: true } } } as const;
export const PART_LINK = { id: true, slug: true, name: true } as const;

/** Uređaj po linku; stari linkovi sa ID-jem iz baze i dalje rade. */
export const findProductByLink = cache(async (param: string) => {
  const keys = linkKeyCandidates(param);
  const items = keys.length ? await db.productModel.findMany({ where: { slug: { in: keys } }, select: PRODUCT_LINK }) : [];
  return pickLinkMatch(param, items) ?? (await db.productModel.findUnique({ where: { id: param }, select: PRODUCT_LINK }));
});

/** Deo po linku; stari linkovi sa ID-jem iz baze i dalje rade. */
export const findPartByLink = cache(async (param: string) => {
  const keys = linkKeyCandidates(param);
  const items = keys.length ? await db.sparePart.findMany({ where: { slug: { in: keys } }, select: PART_LINK }) : [];
  return pickLinkMatch(param, items) ?? (await db.sparePart.findUnique({ where: { id: param }, select: PART_LINK }));
});

/** Stari ili zastareli link (ID, promenjen naziv ili brend) trajno preusmerava na trenutni. */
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

/** Slugovi za šifre artikala (novi uređaj ili promenjena šifra; exceptId je uređaj koji se menja). */
export function productSlugs(client: Client, articleNumbers: string[], exceptId?: string) {
  return freeSlugs(articleNumbers, (bases) =>
    client.productModel.findMany({
      where: { OR: startsWithAny(bases), ...(exceptId ? { NOT: { id: exceptId } } : {}) },
      select: { slug: true },
    }),
  );
}

/** Slugovi za šifre delova (novi deo ili promenjena šifra; exceptId je deo koji se menja). */
export function partSlugs(client: Client, partNumbers: string[], exceptId?: string) {
  return freeSlugs(partNumbers, (bases) =>
    client.sparePart.findMany({
      where: { OR: startsWithAny(bases), ...(exceptId ? { NOT: { id: exceptId } } : {}) },
      select: { slug: true },
    }),
  );
}
