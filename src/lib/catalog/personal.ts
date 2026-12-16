// Omiljeni i nedavno gledani uređaji prijavljenog korisnika.
import "server-only";
import { contentDb as db } from "@/lib/db";
import { PRODUCT_CARD, PUBLIC_PRODUCT } from "./queries";

/** Koliko poslednjih gledanih uređaja čuvamo po korisniku. */
export const RECENT_KEEP = 50;

/** Beleži da je korisnik otvorio uređaj. Ponovno gledanje samo pomera vreme. */
export async function recordView(userId: string, productModelId: string): Promise<void> {
  await db.recentlyViewed.upsert({
    where: { userId_productModelId: { userId, productModelId } },
    create: { userId, productModelId },
    update: { viewedAt: new Date() },
  });
  // Starije od poslednjih RECENT_KEEP brišemo, da istorija ne raste bez kraja.
  const old = await db.recentlyViewed.findMany({
    where: { userId },
    orderBy: { viewedAt: "desc" },
    skip: RECENT_KEEP,
    select: { productModelId: true },
  });
  if (old.length > 0) {
    await db.recentlyViewed.deleteMany({ where: { userId, productModelId: { in: old.map((o) => o.productModelId) } } });
  }
}

/** Nedavno gledani uređaji (samo oni koji se i dalje vide korisnicima), najnoviji prvi. */
export async function recentProducts(userId: string, take: number) {
  const rows = await db.recentlyViewed.findMany({
    where: { userId, productModel: PUBLIC_PRODUCT },
    orderBy: { viewedAt: "desc" },
    take,
    select: { productModel: { select: PRODUCT_CARD } },
  });
  return rows.map((r) => r.productModel);
}

/** Omiljeni uređaji korisnika, poslednje dodati prvi. */
export async function favoriteProducts(userId: string) {
  const rows = await db.favorite.findMany({
    where: { userId, productModel: PUBLIC_PRODUCT },
    orderBy: { createdAt: "desc" },
    select: { productModel: { select: PRODUCT_CARD } },
  });
  return rows.map((r) => r.productModel);
}

export async function isFavorite(userId: string, productModelId: string): Promise<boolean> {
  return !!(await db.favorite.findUnique({ where: { userId_productModelId: { userId, productModelId } }, select: { userId: true } }));
}
