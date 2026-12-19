// One PrismaClient for the whole app.
// In development Next.js reloads modules on every change; without this "globalThis" trick
// each reload would open new database connections until we run out.
//
// Note: creating the client doesn't open a connection. It opens on the first query,
// so the build (e.g. in CI) works without DATABASE_URL.
import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { applyTranslations, expandArgs, translationSuffix } from "@/lib/i18n/content";
import { getLocale } from "@/lib/i18n/server";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

// Same client, but reads return content in the user's language (nameEn/nameSl instead of name,
// when a translation exists). Public pages use it; admin uses `db` and sees the Serbian original.
// Writing through contentDb works the same as through db (only reads are translated).
const READ_OPERATIONS = new Set(["findMany", "findFirst", "findFirstOrThrow", "findUnique", "findUniqueOrThrow"]);

export const contentDb = db.$extends({
  name: "content-translations",
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (!READ_OPERATIONS.has(operation)) return query(args);
        const suffix = translationSuffix(await getLocale());
        if (!suffix) return query(args);
        const result = await query(expandArgs(model, args as Record<string, unknown>, suffix) as typeof args);
        return applyTranslations(result, suffix);
      },
    },
  },
});
