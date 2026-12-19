// Settings for the Prisma command line (migrations, seed).
// Prisma 7 no longer reads .env by itself, so we load it here with dotenv.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrations use the direct connection (Neon: the URL without "-pooler").
    // The app uses DATABASE_URL (pooled) from src/lib/db.ts.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  },
});
