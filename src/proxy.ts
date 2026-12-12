// Proxy (ranije "middleware") se izvršava pre svake stranice.
// Ovde radimo samo brzu proveru: ako nema kolačića sesije, odmah na /login.
// Prava provera (da li sesija važi, da li je nalog aktivan, koja je uloga)
// je u src/lib/auth/dal.ts, na svakoj stranici i u svakom Server Action-u.
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/token";

const PUBLIC_PATHS = ["/login", "/register", "/api/health"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

  if (!isPublic && !request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Ne proveravamo statične fajlove (JS, CSS, slike), samo stranice i API.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
