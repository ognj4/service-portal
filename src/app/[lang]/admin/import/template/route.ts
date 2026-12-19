// GET /admin/import/template: empty Excel import template (admins only).
// ?for=product-parts: template for importing the parts list from one device's page.
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { canAccessAdmin } from "@/lib/auth/roles";
import { buildProductPartsTemplate, buildTemplate } from "@/lib/import/template";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !canAccessAdmin(user.role)) return new Response("Not allowed.", { status: 403 });
  const productParts = request.nextUrl.searchParams.get("for") === "product-parts";
  const bytes = productParts ? await buildProductPartsTemplate() : await buildTemplate();
  const fileName = productParts ? "service-portal-product-parts-template.xlsx" : "service-portal-import-template.xlsx";
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
