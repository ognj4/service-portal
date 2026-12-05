// Početni podaci koji su isti u svakom okruženju (lokalno, Neon, produkcija).
// Pokreće se sa: pnpm db:seed. Bezbedno je pokrenuti više puta (upsert).
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const countries = [
  { code: "RS", name: "Serbia" },
  { code: "BA", name: "Bosnia and Herzegovina" },
  { code: "ME", name: "Montenegro" },
  { code: "MK", name: "North Macedonia" },
  { code: "HR", name: "Croatia" },
  { code: "SI", name: "Slovenia" },
];

async function main() {
  for (const [index, country] of countries.entries()) {
    await prisma.country.upsert({
      where: { code: country.code },
      update: { name: country.name, sortOrder: index },
      create: { ...country, sortOrder: index },
    });
  }
  console.log(`Seed: ${countries.length} zemalja.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
