// GET /api/files/<id>: the only way to get a file (images and documents). ?download asks for a download.
// Files have no public links. Here we check that the viewer (signed-in user or visitor) may see
// the file, then send R2 files to a signed link that is valid for 5 minutes (locally we return the file).
// Visitors get only files that are used somewhere public: images of published devices, parts and
// brands, drawings, public documents and news. Never service info files or internal documents.
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/dal";
import { canAccessAdmin, visibleVisibilities, type ViewerRole } from "@/lib/auth/roles";
import { readObject } from "@/lib/storage/storage";
import { serviceInfoVisibleTo } from "@/lib/service-info/service-info";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/files/[id]">) {
  const user = await getCurrentUser();
  // A user who still has to change a temporary password gets only what a visitor gets.
  const role: ViewerRole = user && !user.mustChangePassword ? user.role : "VISITOR";

  const { id } = await ctx.params;
  const file = await db.storedFile.findUnique({
    where: { id },
    select: {
      storageKey: true,
      originalName: true,
      mimeType: true,
      // For everyone but admins: is the file used somewhere that is published?
      productImages: { where: { productModel: { publishStatus: "PUBLISHED" } }, select: { id: true }, take: 1 },
      brandLogos: { where: { status: "ACTIVE" }, select: { id: true }, take: 1 },
      productCovers: { where: { publishStatus: "PUBLISHED" }, select: { id: true }, take: 1 },
      partImages: { where: { status: { not: "ARCHIVED" } }, select: { id: true }, take: 1 },
      categoryImages: { where: { status: "ACTIVE" }, select: { id: true }, take: 1 },
      drawingSvgs: { where: { productModel: { publishStatus: "PUBLISHED" } }, select: { id: true }, take: 1 },
      documentVersions: {
        where: { document: { publishStatus: "PUBLISHED", visibility: { in: visibleVisibilities(role) } } },
        select: { id: true },
        take: 1,
      },
      // Matches nothing for visitors (see serviceInfoVisibleTo).
      serviceInfos: { where: serviceInfoVisibleTo(role), select: { id: true }, take: 1 },
      // Home page and news: slide image, news gallery and the fixed background.
      homeSlides: { where: { status: "ACTIVE" }, select: { id: true }, take: 1 },
      homeSlideImages: { where: { homeSlide: { status: "ACTIVE" } }, select: { id: true }, take: 1 },
      homeHeroes: { select: { id: true }, take: 1 },
    },
  });
  // Same answer when the file doesn't exist and when the viewer may not see it: we don't reveal what exists.
  const visible =
    file &&
    (canAccessAdmin(role) ||
      [
        file.productImages,
        file.brandLogos,
        file.categoryImages,
        file.productCovers,
        file.partImages,
        file.drawingSvgs,
        file.serviceInfos,
        file.homeSlides,
        file.homeSlideImages,
        file.homeHeroes,
      ].some(
        (uses) => uses.length > 0,
      ) ||
      file.documentVersions.length > 0);
  if (!file || !visible) return new Response("Not found", { status: 404 });

  const download = request.nextUrl.searchParams.has("download");

  const result = await readObject(file.storageKey, {
    fileName: file.originalName,
    contentType: file.mimeType,
    download,
  });
  if ("redirectUrl" in result) {
    return new Response(null, {
      status: 302,
      headers: { Location: result.redirectUrl, "Cache-Control": "private, max-age=240" },
    });
  }
  return new Response(new Uint8Array(result.body), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(result.body.length),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
      // SVG drawings are cleaned on upload; this is extra protection when one is opened directly.
      ...(file.mimeType === "image/svg+xml"
        ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:" }
        : {}),
    },
  });
}

