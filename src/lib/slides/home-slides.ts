// Home page and news blog (/news, /news/[id]).
// The hero has a fixed background image (HomeSettings) and a card on the right that cycles through news:
// active slides made by the admin, or if there are none, the latest published service
// info (so the card is never empty). Clicking a news item opens its blog post
// (/news/[id]), and for service info its own page.
import "server-only";
import { contentDb as db } from "@/lib/db";
import { SERVICE_INFO_TYPE_LABELS, serviceInfoVisibleTo } from "@/lib/service-info/service-info";
import type { ViewerRole } from "@/lib/auth/roles";
import { getT } from "@/lib/i18n/server";
import { HOME_SETTINGS_ID, HOME_SLIDE_LIMIT, MORE_NEWS_COUNT, SERVICE_INFO_SLIDE_COUNT, isExternalLink, newsPath, newsTags } from "./slides";

export type HeroSlide = {
  id: string;
  title: string;
  text: string | null;
  tag: string | null;
  /** Page with all the information about a slide. */
  href: string;
  imageFileId: string | null;
};

export type HomeSlides = {
  slides: HeroSlide[];
  /** List of all news: /news for admin slides, /service-info when the slider shows service info. */
  allHref: string;
};

const ACTIVE = { status: "ACTIVE" } as const;
const ORDER = [{ sortOrder: "asc" as const }, { createdAt: "desc" as const }];

/** `role`: when there are no slides, service info this role may see is shown (staff only; none for visitors and regular users). */
export async function homeSlides(role: ViewerRole): Promise<HomeSlides> {
  const slides = await db.homeSlide.findMany({
    where: ACTIVE,
    orderBy: ORDER,
    take: HOME_SLIDE_LIMIT,
    select: { id: true, title: true, text: true, tag: true, imageFileId: true },
  });
  if (slides.length > 0) {
    return { slides: slides.map((slide) => ({ ...slide, href: newsPath(slide.id) })), allHref: "/news" };
  }

  const news = await db.serviceInfo.findMany({
    where: serviceInfoVisibleTo(role),
    orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take: SERVICE_INFO_SLIDE_COUNT,
    select: { id: true, number: true, title: true, summary: true, type: true, brand: { select: { name: true } } },
  });
  const t = await getT();
  return {
    slides: news.map((item) => ({
      id: item.id,
      title: item.title,
      text: item.summary ? truncate(item.summary, 140) : [item.number, item.brand?.name].filter(Boolean).join(" · "),
      tag: t(SERVICE_INFO_TYPE_LABELS[item.type]),
      href: `/service-info/${item.id}`,
      imageFileId: null,
    })),
    allHref: "/service-info",
  };
}

/** Fixed background image of the home page hero (the admin changes it at /admin/slides). */
export async function homeHeroImage(): Promise<string | null> {
  const settings = await db.homeSettings.findUnique({ where: { id: HOME_SETTINGS_ID }, select: { heroImageFileId: true } });
  return settings?.heroImageFileId ?? null;
}

const NEWS_CARD = { id: true, title: true, text: true, tag: true, imageFileId: true, createdAt: true } as const;

/**
 * News blog: all active news, newest first, and all tags (for the filter).
 * Tags are in the user's language, so filtering happens after translation.
 */
export async function allNews() {
  const news = await db.homeSlide.findMany({ where: ACTIVE, orderBy: { createdAt: "desc" }, select: NEWS_CARD });
  return { news, tags: newsTags(news) };
}

/** One news item with full text, gallery and a few of the latest ones; null if it doesn't exist or is archived. */
export async function newsItem(id: string) {
  const slide = await db.homeSlide.findFirst({
    where: { id, ...ACTIVE },
    select: {
      ...NEWS_CARD,
      body: true,
      linkUrl: true,
      images: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, fileId: true } },
    },
  });
  if (!slide) return null;
  const more = await db.homeSlide.findMany({
    where: { ...ACTIVE, id: { not: id } },
    orderBy: { createdAt: "desc" },
    take: MORE_NEWS_COUNT,
    select: NEWS_CARD,
  });
  return { ...slide, external: slide.linkUrl ? isExternalLink(slide.linkUrl) : false, more };
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}
