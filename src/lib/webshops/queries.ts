// Linkovi ka webshopu za korisnika: aktivni webshopovi i samo upisani linkovi.
// Webshop zemlje korisnika ide prvi (veliko dugme Buy); ostali se prikazuju kao mali linkovi
// sa oznakom zemlje (npr. BA, SI).
import "server-only";
import { db } from "@/lib/db";
import { webshopUrl } from "./webshops";

export type ShopLink = {
  webshop: string;
  url: string;
  /** Oznake zemalja webshopa, npr. "BA" ili "HR, SI". */
  countries: string;
  /** Da li je webshop za zemlju korisnika. */
  own: boolean;
};

/** Deo → linkovi ka webshopovima: prvo za zemlju korisnika, pa ostali redom webshopova. */
export async function shopLinksForParts(countryId: string, partIds: string[]): Promise<Record<string, ShopLink[]>> {
  if (partIds.length === 0) return {};
  const links = await db.partWebshopLink.findMany({
    where: { partId: { in: partIds }, webshop: { status: "ACTIVE" } },
    orderBy: [{ webshop: { sortOrder: "asc" } }, { webshop: { name: "asc" } }],
    select: {
      partId: true,
      articleCode: true,
      url: true,
      webshop: {
        select: {
          name: true,
          urlTemplate: true,
          countries: { select: { id: true, code: true }, orderBy: { sortOrder: "asc" } },
        },
      },
    },
  });
  const result: Record<string, ShopLink[]> = {};
  for (const link of links) {
    (result[link.partId] ??= []).push({
      webshop: link.webshop.name,
      url: webshopUrl(link.webshop.urlTemplate, link),
      countries: link.webshop.countries.map((c) => c.code).join(", "),
      own: link.webshop.countries.some((c) => c.id === countryId),
    });
  }
  for (const list of Object.values(result)) list.sort((a, b) => Number(b.own) - Number(a.own));
  return result;
}
