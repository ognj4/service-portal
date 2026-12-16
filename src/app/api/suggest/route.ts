// GET /api/suggest?q=vk&scope=all|parts: predlozi za padajući prozor ispod polja za pretragu.
// Samo za prijavljene (ista provera kao stranice); vraća najviše nekoliko redova.
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { parseSuggestScope, suggestQuery, type SuggestResponse } from "@/lib/catalog/suggest";
import { suggest } from "@/lib/catalog/suggest-queries";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword) return Response.json({ error: "Sign in to search." }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const query = suggestQuery(params.get("q"));
  const items = query ? await suggest(query, parseSuggestScope(params.get("scope")), user.role) : [];
  const body: SuggestResponse = { query, items };
  // Kratko keširanje samo u browseru tog korisnika: brisanje slova ne pita bazu ponovo.
  return Response.json(body, { headers: { "Cache-Control": "private, max-age=30" } });
}
