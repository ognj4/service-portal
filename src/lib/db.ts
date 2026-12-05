// Jedan PrismaClient za celu aplikaciju.
// U razvoju Next.js ponovo učitava module pri svakoj izmeni; bez ovog "globalThis" trika
// svako učitavanje bi otvorilo nove konekcije ka bazi dok ih ne potrošimo.
//
// Napomena: pravljenje klijenta ne otvara vezu. Veza se otvara tek na prvi upit,
// zato build (npr. u CI-ju) prolazi i bez DATABASE_URL.
import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
