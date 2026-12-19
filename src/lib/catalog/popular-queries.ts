// Queries for "Popular" on the home page (see popular.ts): views by all users in the last 90 days.
import "server-only";
import { io } from "next/cache";
import { contentDb as db } from "@/lib/db";
import { categorySlugPath, visibleCategoryIds } from "./browse";
import { productPath } from "./links";
import { PUBLIC_PRODUCT } from "./queries";
import { rankPopular, type PopularLink } from "./popular";

const WINDOW_DAYS = 90;
const TOP_PRODUCTS = 40;

export async function popularLinks(): Promise<PopularLink[]> {
  // The time window depends on the current time, so this part always runs per request.
  await io();
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const grouped = await db.recentlyViewed.groupBy({
    by: ["productModelId"],
    where: { viewedAt: { gte: since }, productModel: PUBLIC_PRODUCT },
    _count: { productModelId: true },
    orderBy: { _count: { productModelId: "desc" } },
    take: TOP_PRODUCTS,
  });
  if (grouped.length === 0) return [];
  const views = new Map(grouped.map((g) => [g.productModelId, g._count.productModelId]));

  const products = await db.productModel.findMany({
    where: { id: { in: [...views.keys()] }, ...PUBLIC_PRODUCT },
    select: {
      id: true,
      name: true,
      slug: true,
      brandId: true,
      brand: { select: { slug: true } },
      categoryLinks: { select: { categoryId: true } },
    },
  });

  // All categories of those brands, to check the category is visible and build its link.
  const brandIds = [...new Set(products.map((p) => p.brandId))];
  const categories = await db.category.findMany({
    where: { brandId: { in: brandIds } },
    select: { id: true, parentId: true, slug: true, name: true, sortOrder: true, status: true, brandId: true },
  });
  const byId = new Map(categories.map((c) => [c.id, c]));
  const brandCategories = (brandId: string) => categories.filter((c) => c.brandId === brandId);

  return rankPopular(
    views,
    products.map((product) => {
      const own = brandCategories(product.brandId);
      const linked = product.categoryLinks.map((l) => l.categoryId).filter((id) => byId.has(id));
      const visible = visibleCategoryIds(own, linked);
      return {
        id: product.id,
        label: product.name,
        href: productPath(product),
        categories: linked
          .filter((id) => visible.has(id))
          .map((id) => ({
            label: byId.get(id)!.name,
            href: `/brands/${product.brand.slug}/${categorySlugPath(own, id).join("/")}`,
          })),
      };
    }),
  );
}
