// Početna strana i blog novosti (/news, /news/[id]).
// Uvodni deo ima stalnu pozadinsku sliku (HomeSettings), a desno karticu koja vrti novosti:
// aktivne slajdove koje je napravio admin, a kad ih nema, poslednje objavljene servisne
// informacije (da kartica nikad nije prazna). Klik na novost otvara njen post na blogu
// (/news/[id]), a za servisnu informaciju njenu stranicu.
import "server-only";
import { contentDb as db } from "@/lib/db";
import { SERVICE_INFO_TYPE_LABELS, serviceInfoVisibleTo } from "@/lib/service-info/service-info";
import type { Role } from "@/generated/prisma/enums";
import { getT } from "@/lib/i18n/server";
import { HOME_SETTINGS_ID, HOME_SLIDE_LIMIT, MORE_NEWS_COUNT, SERVICE_INFO_SLIDE_COUNT, isExternalLink, newsPath, newsTags } from "./slides";

export type HeroSlide = {
  id: string;
  title: string;
  text: string | null;
  tag: string | null;
  /** Stranica sa svim informacijama o slajdu. */
  href: string;
  imageFileId: string | null;
};

export type HomeSlides = {
  slides: HeroSlide[];
  /** Lista svih novosti: /news za slajdove iz admina, /service-info kad slider prikazuje servisne informacije. */
  allHref: string;
};

const ACTIVE = { status: "ACTIVE" } as const;
const ORDER = [{ sortOrder: "asc" as const }, { createdAt: "desc" as const }];

/** `role`: kad nema slajdova, prikazuju se servisne informacije koje ta uloga sme da vidi. */
export async function homeSlides(role: Role): Promise<HomeSlides> {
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

/** Stalna pozadinska slika uvodnog dela početne strane (admin je menja na /admin/slides). */
export async function homeHeroImage(): Promise<string | null> {
  const settings = await db.homeSettings.findUnique({ where: { id: HOME_SETTINGS_ID }, select: { heroImageFileId: true } });
  return settings?.heroImageFileId ?? null;
}

const NEWS_CARD = { id: true, title: true, text: true, tag: true, imageFileId: true, createdAt: true } as const;

/**
 * Blog novosti: sve aktivne novosti, najnovije prve, i sve oznake (za filter).
 * Oznake su na jeziku korisnika, pa se filtrira posle prevoda.
 */
export async function allNews() {
  const news = await db.homeSlide.findMany({ where: ACTIVE, orderBy: { createdAt: "desc" }, select: NEWS_CARD });
  return { news, tags: newsTags(news) };
}

/** Jedna novost sa punim tekstom, galerijom i još nekoliko najnovijih; null kad ne postoji ili je arhivirana. */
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
