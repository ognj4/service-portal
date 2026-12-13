// GET /admin/import/template: prazan Excel šablon za uvoz (samo za admine).
import { getCurrentUser } from "@/lib/auth/dal";
import { canAccessAdmin } from "@/lib/auth/roles";
import { buildTemplate } from "@/lib/import/template";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !canAccessAdmin(user.role)) return new Response("Not allowed.", { status: 403 });
  const bytes = await buildTemplate();
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="service-portal-import-template.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
