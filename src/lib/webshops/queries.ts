// Webshop links for users: active webshops and only links that are filled in.
// The webshop for the user's country comes first (big Buy button); the others are shown as small links
// with a country label (e.g. BA, SI).
import "server-only";
import { db } from "@/lib/db";
import { webshopUrl } from "./webshops";

export type ShopLink = {
  webshop: string;
  url: string;
  /** Webshop country labels, e.g. "BA" or "HR, SI". */
  countries: string;
  /** True when the webshop is for the viewer's country. */
  own: boolean;
};

/**
 * Part → webshop links: the viewer's country first, then the rest in webshop order.
 * `countryCode` is the user's country, or for visitors and newer accounts the country of the
 * site language (see marketCountry). With no country, all webshops are shown as small links.
 */
export async function shopLinksForParts(countryCode: string | null, partIds: string[]): Promise<Record<string, ShopLink[]>> {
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
          countries: { select: { code: true }, orderBy: { sortOrder: "asc" } },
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
      own: countryCode !== null && link.webshop.countries.some((c) => c.code.toUpperCase() === countryCode.toUpperCase()),
    });
  }
  for (const list of Object.values(result)) list.sort((a, b) => Number(b.own) - Number(a.own));
  return result;
}
