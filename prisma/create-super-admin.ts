// Creates the first Super Admin (or turns an existing user back into a Super Admin).
// A Super Admin can't be created in the app, because there is nobody to approve them.
//
// Usage:
//   pnpm create-super-admin --username ognjen --email ognjen@example.com --first Ognjen --last Admin
//
// The script prints a temporary password. On first sign-in the app asks for a new one.
import "dotenv/config";
import { parseArgs } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { generateTemporaryPassword, hashPassword } from "../src/lib/auth/password";
import { usernameSchema } from "../src/lib/auth/validation";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }),
});

async function main() {
  const { values } = parseArgs({
    options: {
      username: { type: "string" },
      email: { type: "string" },
      first: { type: "string" },
      last: { type: "string" },
      company: { type: "string", default: "Service Portal" },
      country: { type: "string", default: "RS" },
    },
  });

  if (!values.username || !values.email || !values.first || !values.last) {
    throw new Error(
      "Obavezno: --username, --email, --first, --last (opciono --company, --country RS)",
    );
  }

  const parsedUsername = usernameSchema.safeParse(values.username);
  if (!parsedUsername.success) {
    throw new Error(`Korisničko ime: ${parsedUsername.error.issues[0]?.message}`);
  }
  const username = parsedUsername.data;
  const email = values.email.trim().toLowerCase();
  const country = await prisma.country.findUnique({ where: { code: values.country.toUpperCase() } });
  if (!country) {
    throw new Error(`Zemlja ${values.country} ne postoji. Prvo pokreni: pnpm db:seed`);
  }

  const temporaryPassword = generateTemporaryPassword();
  const data = {
    email,
    firstName: values.first,
    lastName: values.last,
    companyName: values.company,
    countryId: country.id,
    role: "SUPER_ADMIN" as const,
    status: "ACTIVE" as const,
    passwordHash: await hashPassword(temporaryPassword),
    mustChangePassword: true,
    approvedAt: new Date(),
  };

  const user = await prisma.user.upsert({
    where: { username },
    update: data,
    create: { username, ...data },
  });
  await prisma.session.deleteMany({ where: { userId: user.id } });
  await prisma.auditLog.create({
    data: {
      action: "CREATE",
      entityType: "User",
      entityId: user.id,
      after: { username, role: "SUPER_ADMIN", source: "create-super-admin script" },
    },
  });

  console.log(`Super Admin "${username}" je spreman.`);
  console.log(`Privremena lozinka: ${temporaryPassword}`);
  console.log("Pri prvoj prijavi aplikacija traži novu lozinku.");
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
