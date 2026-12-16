// Proxy (ranije "middleware") se izvršava pre svake stranice.
// 1. Jezik: stranice su u src/app/[lang]/, a adrese ostaju bez jezika (/products/...).
//    Proxy bira jezik (kolačić, pa jezik browsera) i interno prepisuje adresu na /sr|en|sl/...
//    Adresa sa jezikom (npr. /en/products/...) postavlja taj jezik i vraća na adresu bez njega,
//    pa link sa jezikom može da se pošalje nekome.
// 2. Prijava: ako nema kolačića sesije, odmah na /login. Prava provera (da li sesija važi,
//    da li je nalog aktivan, koja je uloga) je u src/lib/auth/dal.ts, na svakoj stranici i akciji.
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/token";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, isLocale, resolveLocale } from "@/lib/i18n/config";

const PUBLIC_PATHS = ["/login", "/register", "/api/health"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const prefix = pathname.split("/")[1];
  if (isLocale(prefix)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(prefix.length + 1) || "/";
    const response = NextResponse.redirect(url);
    response.cookies.set(LOCALE_COOKIE, prefix, { path: "/", maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax" });
    return response;
  }

  const isPublic = PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (!isPublic && !request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // API rute nisu prevedene stranice (jezik same čitaju iz kolačića).
  if (pathname.startsWith("/api/")) return NextResponse.next();

  const locale = resolveLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = pathname === "/" ? `/${locale}` : `/${locale}${pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Ne proveravamo statične fajlove (JS, CSS, slike), samo stranice i API.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
