/**
 * The bulk upload's folder mode, from the command line - same rules
 * (src/lib/bulk-folder.ts), same writes (createBulkDesign), photos
 * shrunk to 1800px like the browser does.
 *
 *   npx tsx --conditions=react-server scripts/import-design-folder.ts [folder=products]          # dry run
 *   npx tsx --conditions=react-server scripts/import-design-folder.ts [folder=products] --apply  # write
 *
 * Existing designs of the same name and collection are updated (photos
 * replaced); everything else is created.
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { db } from "../src/lib/db";
import { collectionFinder, groupFolder, type FolderItem } from "../src/lib/bulk-folder";
import { checkBulkDesigns, createBulkDesign } from "../src/lib/admin/bulk-designs";
import { storeImage } from "../src/lib/storage";

const apply = process.argv.includes("--apply");
const root = path.resolve(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "products");

function walk(dir: string, out: FolderItem<string>[]) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (!e.name.startsWith(".") && !e.name.startsWith("~$") && /\.(jpe?g|png|webp)$/i.test(e.name))
      out.push({ file: full, name: e.name, path: path.relative(path.dirname(root), full).split(path.sep).join("/") });
  }
}

/** Same as the browser: over 600 KB -> max 1800px JPEG, kept only if smaller. */
async function prepare(file: string): Promise<{ bytes: Uint8Array; kind: "jpg" | "png" | "webp" }> {
  const raw = fs.readFileSync(file);
  const ext = path.extname(file).toLowerCase();
  const kind = ext === ".png" ? "png" : ext === ".webp" ? "webp" : "jpg";
  if (raw.length <= 600 * 1024) return { bytes: raw, kind };
  const out = await sharp(raw)
    .rotate()
    .resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 88 })
    .toBuffer();
  return out.length < raw.length ? { bytes: out, kind: "jpg" } : { bytes: raw, kind };
}

async function upload(file: string): Promise<string> {
  const { bytes, kind } = await prepare(file);
  return storeImage(bytes, kind, "site");
}

async function main() {
  console.log(`database: ${new URL(process.env.DATABASE_URL ?? "").host} | ${apply ? "APPLY" : "dry run"}`);
  const items: FolderItem<string>[] = [];
  walk(root, items);
  const collections = await db.designCategory.findMany({ select: { slug: true, name: true, deviceSlugs: true } });
  const { designs, rest } = groupFolder(items, collectionFinder(collections));
  if (rest.length) console.log(`ignored (not in <skin type>/<design>/): ${rest.length}`);

  const rows = designs.map((d) => {
    const listed = collections.find((c) => c.slug === d.collection)?.deviceSlugs ?? [];
    return { d, row: { key: d.key, name: d.name, collection: d.collection, categories: listed.length ? listed : d.categories, replace: true } };
  });
  const checks = await checkBulkDesigns(rows.map((r) => r.row));
  const bad = checks.filter((c) => c.problems.length);
  console.log(`${designs.length} designs from ${items.length} files: ${checks.filter((c) => c.update).length} update, ${checks.filter((c) => !c.update && !c.problems.length).length} new, ${bad.length} with problems`);
  for (const b of bad) console.log(`  !! ${b.key}: ${b.problems.join("; ")}`);
  if (!apply || bad.length) {
    await db.$disconnect();
    if (bad.length) process.exit(1);
    return;
  }

  let n = 0;
  for (const { d, row } of rows) {
    n++;
    const main = await upload(d.main!);
    const media: { url: string; role: "MOCKUP" | "LISTING"; deviceSlug: string | null }[] = [];
    for (let i = 0; i < d.extras.length; i += 4) {
      const batch = d.extras.slice(i, i + 4);
      const urls = await Promise.all(batch.map((e) => upload(e.file)));
      urls.forEach((url, j) => media.push({ url, role: batch[j].role, deviceSlug: batch[j].device }));
    }
    const r = await createBulkDesign({ ...row, imageUrl: main, media });
    console.log(`${n}/${rows.length} ${r.ok ? (r.updated ? "updated" : "added") : "FAILED " + r.message}: ${d.name} (${media.length + 1} photos)`);
    if (!r.ok) process.exitCode = 1;
  }
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});
