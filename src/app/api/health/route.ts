// GET /api/health: is the app running and can it reach the database.
// Render uses it to check that a new version is live, and we use it to check the Neon connection.
import { connection } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  // Tells Next.js not to prepare this ahead of time at build,
  // but to run it on every request (every call really asks the database).
  await connection();

  if (!process.env.DATABASE_URL) {
    return Response.json({ status: "degraded", database: "not configured" }, { status: 503 });
  }

  try {
    const countries = await db.country.count();
    return Response.json({ status: "ok", database: "ok", countries });
  } catch (error) {
    console.error("Health check: baza nije dostupna", error);
    return Response.json({ status: "degraded", database: "error" }, { status: 503 });
  }
}
