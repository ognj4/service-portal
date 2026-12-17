// GET /api/drawings/<id>: sadržaj SVG crteža za interaktivni prikaz na stranici uređaja.
// Crtež se više ne ubacuje u HTML stranice (veliki crteži su trošili previše memorije na serveru
// i na telefonu), nego ga browser učitava ovde, tek kad se crtež prikaže. Odgovor ide preko našeg
// servera (ne preko potpisanog R2 linka), jer browser ne sme da čita fajl sa drugog domena.
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/dal";
import { canAccessAdmin } from "@/lib/auth/roles";
import { PUBLIC_PRODUCT } from "@/lib/catalog/queries";
import { getObjectBytes } from "@/lib/storage/storage";

export async function GET(_request: Request, ctx: RouteContext<"/api/drawings/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in to view this drawing.", { status: 401 });

  const { id } = await ctx.params;
  const drawing = await db.drawing.findFirst({
    where: {
      id,
      // Obični korisnici vide samo crteže objavljenih uređaja i objavljenih revizija.
      ...(canAccessAdmin(user.role)
        ? {}
        : {
            productModel: PUBLIC_PRODUCT,
            OR: [{ productRevisionId: null }, { productRevision: { publishStatus: "PUBLISHED" } }],
          }),
    },
    select: { svgFile: { select: { storageKey: true } } },
  });
  if (!drawing) return new Response("Not found", { status: 404 });

  const body = await getObjectBytes(drawing.svgFile.storageKey);
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Content-Length": String(body.length),
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
      // SVG je očišćen pri uploadu; ovo je dodatna zaštita kad se otvori direktno.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
    },
  });
}
