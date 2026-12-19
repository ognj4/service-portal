// GET /api/suggest?q=vk&scope=all|parts: suggestions for the dropdown under the search box.
// Open to visitors too; results follow the same role rules as the search page (no service info
// and no OEM numbers for visitors). Returns only a few rows.
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import type { ViewerRole } from "@/lib/auth/roles";
import { parseSuggestScope, suggestQuery, type SuggestResponse } from "@/lib/catalog/suggest";
import { suggest } from "@/lib/catalog/suggest-queries";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  const role: ViewerRole = user && !user.mustChangePassword ? user.role : "VISITOR";

  const params = request.nextUrl.searchParams;
  const query = suggestQuery(params.get("q"));
  const items = query ? await suggest(query, parseSuggestScope(params.get("scope")), role) : [];
  const body: SuggestResponse = { query, items };
  // Short cache in this browser only, so deleting a letter doesn't hit the database again.
  return Response.json(body, { headers: { "Cache-Control": "private, max-age=30" } });
}
