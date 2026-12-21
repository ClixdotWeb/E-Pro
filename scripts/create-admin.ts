/**
 * Make (or promote) an admin from the command line.
 *
 *   npm run admin:create -- owner@example.com 'a long password'
 *   npm run admin:create -- owner@example.com          (promote existing)
 *
 * The dashboard no longer lets the first person to sign in act as
 * admin on an empty shop, so this - which needs DATABASE_URL, i.e.
 * access to the server - is how the first admin is made.
 */
import "dotenv/config";
import { hash } from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

async function main() {
  const [email, password] = process.argv.slice(2);
  if (!email) {
    console.error("Usage: npm run admin:create -- <email> [password]");
    process.exit(1);
  }
  if (password && password.length < 8) {
    console.error("Use a password of at least 8 characters.");
    process.exit(1);
  }

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  const clean = email.trim().toLowerCase();
  const existing = await db.user.findUnique({ where: { email: clean } });

  if (!existing && !password) {
    console.error(`${clean} has no account yet - pass a password to create one.`);
    process.exit(1);
  }

  await db.user.upsert({
    where: { email: clean },
    update: { role: "ADMIN", ...(password ? { passwordHash: await hash(password, 10) } : {}) },
    create: { email: clean, name: "Admin", role: "ADMIN", passwordHash: await hash(password!, 10) },
  });
  console.log(`${clean} is an admin${existing ? " (promoted)" : " (created)"}.`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
