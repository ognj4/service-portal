// GET /admin/export: Excel file with devices or spare parts (admins only).
// ?for=products: devices that match the list filter (brand, status, q), with their parts and parts lists.
// ?for=products&id=...: the same for one device.
// ?for=parts: spare parts that match the list filter (status, q, links, compat, category).
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { canAccessAdmin } from "@/lib/auth/roles";
import { normalizeProductFilter, productListWhere } from "@/lib/catalog/product-filter";
import { db } from "@/lib/db";
import { exportParts, exportProducts } from "@/lib/export/export";
import { normalizePartFilter, partListWhere } from "@/lib/parts/admin-filter";
import { partCategoryBranch } from "../part-categories/options";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !canAccessAdmin(user.role)) return new Response("Not allowed.", { status: 403 });

  const params = request.nextUrl.searchParams;
  const kind = params.get("for");
  let name: string;
  let bytes: Uint8Array;
  if (kind === "parts") {
    const filter = normalizePartFilter({
      status: params.get("status"),
      q: params.get("q"),
      links: params.get("links"),
      compat: params.get("compat"),
      category: params.get("category"),
    });
    const [shops, categoryIds] = await Promise.all([
      db.webshop.findMany({ where: { status: "ACTIVE" }, select: { id: true } }),
      partCategoryBranch(filter.category),
    ]);
    name = "spare-parts";
    bytes = await exportParts(partListWhere(filter, shops.map((shop) => shop.id), categoryIds));
  } else if (kind === "products" && params.has("id")) {
    const id = params.get("id")!;
    const product = await db.productModel.findUnique({ where: { id }, select: { slug: true } });
    if (!product) return new Response("Not found.", { status: 404 });
    name = `product-${product.slug}`;
    bytes = await exportProducts({ id });
  } else if (kind === "products") {
    const filter = normalizeProductFilter({ brandId: params.get("brand"), status: params.get("status"), q: params.get("q") });
    name = "products";
    bytes = await exportProducts(productListWhere(filter));
  } else {
    return new Response("Not found.", { status: 404 });
  }

  const fileName = `service-portal-${name}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
