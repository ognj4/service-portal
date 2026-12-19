// Home page slides: admin form checks. Pure functions (no database), easy to test.
import * as z from "zod";
import { translationKeys, translationShape } from "@/lib/i18n/translation-fields";

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} is too long.` })
    .transform((v) => v || null);

/** A link is either a portal path (starts with /) or a full URL (https://...). */
export function isSlideLink(value: string): boolean {
  if (value.startsWith("/")) return !value.startsWith("//");
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** Whether the link leads outside the portal (opens in a new tab). */
export function isExternalLink(value: string): boolean {
  return !value.startsWith("/");
}

/** Max length of the full slide text (news page). */
export const HOME_SLIDE_BODY_MAX = 5000;

export const HomeSlideSchema = z.object({
  title: z.string().trim().min(1, { error: "Title is required." }).max(120, { error: "Title is too long." }),
  text: optionalText("Text", 300),
  tag: optionalText("Tag", 30),
  body: optionalText("Full text", HOME_SLIDE_BODY_MAX),
  ...translationShape({ title: 120, text: 300, tag: 30, body: HOME_SLIDE_BODY_MAX }),
  linkUrl: z
    .string()
    .trim()
    .max(1000, { error: "Link is too long." })
    .refine((v) => v === "" || isSlideLink(v), { error: "Use a portal address like /products/... or a full https:// link." })
    .transform((v) => v || null),
  status: z.enum(["ACTIVE", "ARCHIVED"], { error: "Select a status." }),
  sortOrder: z.coerce.number({ error: "Enter a whole number." }).int({ error: "Enter a whole number." }).min(0).max(9999),
});

export const HOME_SLIDE_TRANSLATED = ["title", "text", "tag", "body"] as const;
export const HOME_SLIDE_FIELDS = ["title", "text", "tag", "body", "linkUrl", "status", "sortOrder", ...translationKeys(HOME_SLIDE_TRANSLATED)] as const;

/** News blog post: image, full text, gallery and a button to the link. */
export function newsPath(id: string): string {
  return `/news/${id}`;
}

/** Distinct news tags, in the order they first appear (newest first). */
export function newsTags(news: readonly { tag: string | null }[]): string[] {
  return [...new Set(news.map((item) => item.tag?.trim()).filter((tag): tag is string => !!tag))];
}

/** The only row in HomeSettings. */
export const HOME_SETTINGS_ID = "home";

/** How many other news items are offered below the post. */
export const MORE_NEWS_COUNT = 3;

/** Max slides in the slider (and how many service news items when there are no admin slides). */
export const HOME_SLIDE_LIMIT = 6;
export const SERVICE_INFO_SLIDE_COUNT = 4;
