// GET /api/drawings/<id>: SVG content of a drawing for the interactive view on the device page.
// The drawing is not put into the page HTML (big drawings used too much memory on the server and
// on phones); the browser loads it from here only when the drawing is shown. The response goes
// through our server (not a signed R2 link) because the browser can't read a file from another domain.
// Exploded views are public, so visitors get drawings of published devices too.
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/dal";
import { canAccessAdmin } from "@/lib/auth/roles";
import { PUBLIC_PRODUCT } from "@/lib/catalog/queries";
import { getObjectBytes } from "@/lib/storage/storage";

export async function GET(_request: Request, ctx: RouteContext<"/api/drawings/[id]">) {
  const user = await getCurrentUser();
  const isAdmin = user !== null && !user.mustChangePassword && canAccessAdmin(user.role);

  const { id } = await ctx.params;
  const drawing = await db.drawing.findFirst({
    where: {
      id,
      // Everyone but admins sees only drawings of published devices and published revisions.
      ...(isAdmin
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
      // The SVG is cleaned on upload; this is extra protection when it is opened directly.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
    },
  });
}
