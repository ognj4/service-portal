"use server";
// Server Actions za omiljene uređaje i istoriju gledanja. Svaki korisnik menja samo svoje.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { PUBLIC_PRODUCT } from "@/lib/catalog/queries";

/** Dodaje uređaj u omiljene ili ga uklanja. Vraća novo stanje. */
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

/** Briše celu istoriju gledanja korisnika. */
export async function clearRecentlyViewed(): Promise<void> {
  const user = await requireUser();
  await db.recentlyViewed.deleteMany({ where: { userId: user.id } });
  // Panel se vidi i na stranicama uređaja, pa osvežavamo sve, ne samo početnu.
  revalidatePath("/", "layout");
}
