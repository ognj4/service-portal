// The proxy (formerly "middleware") runs before every page.
// 1. Language: pages live in src/app/[lang]/, but URLs stay without a language (/products/...).
//    The proxy picks the language (cookie, then browser language) and rewrites the URL to /sr|en|sl/...
//    A URL with a language (e.g. /en/products/...) sets that language and redirects to the URL
//    without it, so a link with a language can be shared.
// 2. Sign-in: visitors can browse the catalog without an account. Pages that are only for
//    signed-in users (listed below) send visitors to /login right away. This is only a shortcut:
//    the real checks (valid session, active account, role) run on every page and action, see
//    src/lib/auth/dal.ts and src/lib/auth/roles.ts.
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/token";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, isLocale, resolveLocale } from "@/lib/i18n/config";

// Only for signed-in users. Everything else is open to visitors, and each page decides what
// a visitor may see.
const MEMBER_PATHS = ["/admin", "/profile", "/favorites", "/notifications", "/feedback", "/service-info", "/change-password"];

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

  const membersOnly = MEMBER_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (membersOnly && !request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // API routes are not translated pages (they read the language from the cookie themselves).
  if (pathname.startsWith("/api/")) return NextResponse.next();

  const locale = resolveLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = pathname === "/" ? `/${locale}` : `/${locale}${pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Skip static files (JS, CSS, images); run only for pages and the API.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
