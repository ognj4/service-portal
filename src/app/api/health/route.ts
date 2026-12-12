// GET /api/health: da li aplikacija radi i da li vidi bazu.
// Koristi ga Render da proveri da je nova verzija živa, a mi da proverimo vezu sa Neonom.
import { connection } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  // Kaže Next.js-u da ovo ne sme da se pripremi unapred pri build-u,
  // nego da se izvrši na svaki zahtev (svaki poziv zaista pita bazu).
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
