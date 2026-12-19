"use server";
// Server Actions for favorite devices and view history. Each user changes only their own.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { PUBLIC_PRODUCT } from "@/lib/catalog/queries";

/** Adds a device to favorites or removes it. Returns the new state. */
export async function setFavorite(productModelId: string, favorite: boolean): Promise<boolean> {
  const user = await requireUser();
  const key = { userId_productModelId: { userId: user.id, productModelId } };
  if (favorite) {
    const product = await db.productModel.findFirst({ where: { id: productModelId, ...PUBLIC_PRODUCT }, select: { id: true } });
    if (!product) return false;
    await db.favorite.upsert({ where: key, create: { userId: user.id, productModelId }, update: {} });
  } else {
    await db.favorite.deleteMany({ where: { userId: user.id, productModelId } });
  }
  revalidatePath("/favorites");
  return favorite;
}

/** Deletes the user's whole view history. */
export async function clearRecentlyViewed(): Promise<void> {
  const user = await requireUser();
  await db.recentlyViewed.deleteMany({ where: { userId: user.id } });
  // The panel is also on device pages, so we refresh everything, not just the home page.
  revalidatePath("/", "layout");
}
