// GET /api/files/<id>: jedini put do fajla (slike i dokumenti). ?download traži preuzimanje.
// Fajlovi nemaju javne linkove. Ovde proveravamo da je korisnik prijavljen i da sme da vidi fajl,
// pa ga za R2 šaljemo na potpisan link koji važi 5 minuta (lokalno vraćamo sam fajl).
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/dal";
import { canAccessAdmin, visibleVisibilities } from "@/lib/auth/roles";
import { readObject } from "@/lib/storage/storage";
import { serviceInfoVisibleTo } from "@/lib/service-info/service-info";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/files/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in to view this file.", { status: 401 });

  const { id } = await ctx.params;
  const file = await db.storedFile.findUnique({
    where: { id },
    select: {
      storageKey: true,
      originalName: true,
      mimeType: true,
      // Za obične korisnike: da li se fajl koristi negde gde je objavljen.
      productImages: { where: { productModel: { publishStatus: "PUBLISHED" } }, select: { id: true }, take: 1 },
      brandLogos: { where: { status: "ACTIVE" }, select: { id: true }, take: 1 },
      productCovers: { where: { publishStatus: "PUBLISHED" }, select: { id: true }, take: 1 },
      partImages: { where: { status: { not: "ARCHIVED" } }, select: { id: true }, take: 1 },
      categoryImages: { where: { status: "ACTIVE" }, select: { id: true }, take: 1 },
      drawingSvgs: { where: { productModel: { publishStatus: "PUBLISHED" } }, select: { id: true }, take: 1 },
      documentVersions: {
        where: { document: { publishStatus: "PUBLISHED", visibility: { in: visibleVisibilities(user.role) } } },
        select: { id: true },
        take: 1,
      },
      serviceInfos: { where: serviceInfoVisibleTo(user.role), select: { id: true }, take: 1 },
      // Početna strana i novosti: slika slajda, galerija novosti i stalna pozadina.
      homeSlides: { where: { status: "ACTIVE" }, select: { id: true }, take: 1 },
      homeSlideImages: { where: { homeSlide: { status: "ACTIVE" } }, select: { id: true }, take: 1 },
      homeHeroes: { select: { id: true }, take: 1 },
    },
  });
  // Isti odgovor kad fajl ne postoji i kad korisnik ne sme da ga vidi: ne otkrivamo šta postoji.
  const visible =
    file &&
    (canAccessAdmin(user.role) ||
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
      // SVG crtež je očišćen pri uploadu; ovo je dodatna zaštita kad se otvori direktno.
      ...(file.mimeType === "image/svg+xml"
        ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:" }
        : {}),
    },
  });
}

