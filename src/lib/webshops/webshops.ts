// Webshopovi i linkovi delova: provera unosa i pravljenje adrese. Čiste funkcije (bez baze).
import * as z from "zod";

export const CODE_PLACEHOLDER = "{code}";

const httpUrl = (label: string) =>
  z
    .string()
    .trim()
    .max(1000, { error: `${label} is too long.` })
    .refine(
      (v) => {
        try {
          const url = new URL(v);
          return url.protocol === "https:" || url.protocol === "http:";
        } catch {
          return false;
        }
      },
      { error: `${label} must start with https://` },
    );

export const WebshopSchema = z.object({
  name: z.string().trim().min(1, { error: "Name is required." }).max(100, { error: "Name is too long." }),
  urlTemplate: httpUrl("Link template").refine((v) => v.includes(CODE_PLACEHOLDER), {
    error: `Put ${CODE_PLACEHOLDER} where the part code goes.`,
  }),
  status: z.enum(["ACTIVE", "ARCHIVED"], { error: "Select a status." }),
  sortOrder: z.coerce.number({ error: "Enter a whole number." }).int({ error: "Enter a whole number." }).min(0).max(9999),
});

export const WEBSHOP_FIELDS = ["name", "urlTemplate", "status", "sortOrder"] as const;

/** Link dela na jednom webshopu: šifra je obavezna, tačna adresa i ID nisu. */
export const PartWebshopLinkSchema = z.object({
  articleCode: z.string().trim().min(1, { error: "Enter the code." }).max(100, { error: "Code is too long." }),
  url: z.union([z.literal(""), httpUrl("Link")]).transform((v) => v || null),
  externalId: z
    .string()
    .trim()
    .max(100, { error: "ID is too long." })
    .transform((v) => v || null),
});

export const PART_WEBSHOP_LINK_FIELDS = ["articleCode", "url", "externalId"] as const;

/** Adresa dela na webshopu: tačna adresa ako je upisana, inače šablon sa šifrom. */
export function webshopUrl(urlTemplate: string, link: { articleCode: string; url: string | null }): string {
  return link.url ?? urlTemplate.replaceAll(CODE_PLACEHOLDER, encodeURIComponent(link.articleCode));
}
