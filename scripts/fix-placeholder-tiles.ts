/**
 * Clears collection tiles that are known placeholders.
 *
 *   npx tsx scripts/fix-placeholder-tiles.ts           dry run
 *   npx tsx scripts/fix-placeholder-tiles.ts --apply
 *
 * /brand/styles/design-patterns.jpg, solid-pattern.jpg and texture.jpg
 * are byte-for-byte the same Great Wave phone case, so three different
 * collections showed it. A cleared tile falls back to the collection's
 * first design, which is at least that collection's own product. Only
 * rows still pointing at those exact files are touched.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const PLACEHOLDERS = [
  "/brand/styles/design-patterns.jpg",
  "/brand/styles/solid-pattern.jpg",
  "/brand/styles/texture.jpg",
];
const APPLY = process.argv.includes("--apply");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  const rows = await db.designCategory.findMany({
    where: { imageUrl: { in: PLACEHOLDERS } },
    select: { slug: true, imageUrl: true },
  });
  console.log(`${APPLY ? "APPLY" : "DRY RUN"} on ${new URL(process.env.DATABASE_URL!).host}`);
  for (const r of rows) console.log(`  ${r.slug}: ${r.imageUrl} -> (first design's photo)`);
  if (APPLY && rows.length)
    await db.designCategory.updateMany({
      where: { imageUrl: { in: PLACEHOLDERS } },
      data: { imageUrl: null },
    });
  console.log(rows.length ? `${rows.length} tile(s) ${APPLY ? "cleared" : "would be cleared"}.` : "Nothing to clear.");
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
