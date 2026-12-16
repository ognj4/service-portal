// Slajdovi za slider na početnoj: aktivni slajdovi koje je napravio admin, a kad ih nema,
// poslednje objavljene servisne informacije (da slider nikad nije prazan).
import "server-only";
import { contentDb as db } from "@/lib/db";
import { PUBLIC_SERVICE_INFO, SERVICE_INFO_TYPE_LABELS } from "@/lib/service-info/service-info";
import { getT } from "@/lib/i18n/server";
import { HOME_SLIDE_LIMIT, SERVICE_INFO_SLIDE_COUNT, isExternalLink } from "./slides";

export type HeroSlide = {
  id: string;
  title: string;
  text: string | null;
  tag: string | null;
  href: string | null;
  external: boolean;
  imageFileId: string | null;
};

export async function homeSlides(): Promise<HeroSlide[]> {
  const slides = await db.homeSlide.findMany({
    where: { status: "ACTIVE" },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    take: HOME_SLIDE_LIMIT,
    select: { id: true, title: true, text: true, tag: true, linkUrl: true, imageFileId: true },
  });
  if (slides.length > 0) {
    return slides.map(({ linkUrl, ...slide }) => ({
      ...slide,
      href: linkUrl,
      external: linkUrl ? isExternalLink(linkUrl) : false,
    }));
  }

  const news = await db.serviceInfo.findMany({
    where: PUBLIC_SERVICE_INFO,
    orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take: SERVICE_INFO_SLIDE_COUNT,
    select: { id: true, number: true, title: true, summary: true, type: true, brand: { select: { name: true } } },
  });
  const t = await getT();
  return news.map((item) => ({
    id: item.id,
    title: item.title,
    text: item.summary ? truncate(item.summary, 140) : [item.number, item.brand?.name].filter(Boolean).join(" · "),
    tag: t(SERVICE_INFO_TYPE_LABELS[item.type]),
    href: `/service-info/${item.id}`,
    external: false,
    imageFileId: null,
  }));
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}
