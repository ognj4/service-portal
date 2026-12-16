// Jedan PrismaClient za celu aplikaciju.
// U razvoju Next.js ponovo učitava module pri svakoj izmeni; bez ovog "globalThis" trika
// svako učitavanje bi otvorilo nove konekcije ka bazi dok ih ne potrošimo.
//
// Napomena: pravljenje klijenta ne otvara vezu. Veza se otvara tek na prvi upit,
// zato build (npr. u CI-ju) prolazi i bez DATABASE_URL.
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

// Isti klijent, ali čitanje vraća sadržaj na jeziku korisnika (nameEn/nameSl umesto name,
// kad prevod postoji). Koriste ga stranice za korisnike; admin koristi `db` i vidi srpski original.
// Upis kroz contentDb radi isto kao kroz db (prevodi se samo čitanje).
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
