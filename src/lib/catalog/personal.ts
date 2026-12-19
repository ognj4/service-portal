// Favorites and recently viewed devices of the signed-in user.
import "server-only";
import { contentDb as db } from "@/lib/db";
import { PRODUCT_CARD, PUBLIC_PRODUCT } from "./queries";

/** How many recently viewed devices we keep per user. */
export const RECENT_KEEP = 50;

/** Record that the user opened a device. Viewing it again only updates the time. */
export async function recordView(userId: string, productModelId: string): Promise<void> {
  await db.recentlyViewed.upsert({
    where: { userId_productModelId: { userId, productModelId } },
    create: { userId, productModelId },
    update: { viewedAt: new Date() },
  });
  // Delete anything older than the last RECENT_KEEP so the history doesn't grow forever.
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

/** Recently viewed devices (only ones that are still visible), newest first. */
export async function recentProducts(userId: string, take: number) {
  const rows = await db.recentlyViewed.findMany({
    where: { userId, productModel: PUBLIC_PRODUCT },
    orderBy: { viewedAt: "desc" },
    take,
    select: { productModel: { select: PRODUCT_CARD } },
  });
  return rows.map((r) => r.productModel);
}

/** The user's favorite devices, most recently added first. */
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
