// Podešavanje Prisma komandne linije (migracije, seed).
// Prisma 7 više ne čita .env sama, zato ga ovde učitavamo preko dotenv.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migracije idu preko direktne veze (Neon: URL bez "-pooler").
    // Aplikacija koristi DATABASE_URL (pooled) iz src/lib/db.ts.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  },
});
