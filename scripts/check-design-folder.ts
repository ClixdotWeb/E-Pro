/**
 * Dry run of the bulk upload's folder mode, from the command line.
 *
 *   npx tsx scripts/check-design-folder.ts [folder=products]
 *
 * Reads nothing but the folder and the collection list; writes nothing.
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";
import { collectionFinder, groupFolder, type FolderItem } from "../src/lib/bulk-folder";

function walk(dir: string, root: string, out: FolderItem<string>[]) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, root, out);
    else if (!e.name.startsWith(".") && !e.name.startsWith("~$"))
      out.push({ file: full, name: e.name, path: path.relative(path.dirname(root), full).split(path.sep).join("/") });
  }
}

async function main() {
  const root = path.resolve(process.argv[2] ?? "products");
  const items: FolderItem<string>[] = [];
  walk(root, root, items);

  const collections = await db.designCategory.findMany({ select: { slug: true, name: true, deviceSlugs: true } });
  const existingRows = await db.design.findMany({ select: { name: true, categorySlug: true } });
  const existing = new Map(existingRows.map((d) => [d.name.trim().toLowerCase(), d.categorySlug]));
  const { designs, rest } = groupFolder(items, collectionFinder(collections));

  const OK = /\.(jpe?g|png|webp)$/i;
  let problems = 0;
  const byColl = new Map<string, number>();
  for (const g of designs) {
    byColl.set(g.collection, (byColl.get(g.collection) ?? 0) + 1);
    const allowed = collections.find((c) => c.slug === g.collection)!.deviceSlugs;
    const issues: string[] = [];
    if (!g.main) issues.push("NO MAIN PHOTO");
    const was = existing.get(g.name.toLowerCase());
    const note = was === g.collection ? " | UPDATES the design already on the site" : "";
    if (was && was !== g.collection) issues.push(`already on the site in "${was}"`);
    for (const f of [g.main, ...g.extras.map((e) => e.file)].filter(Boolean) as string[]) {
      if (!OK.test(f)) issues.push(`not an image: ${path.basename(f)}`);
      if (fs.statSync(f).size > 40 * 1024 * 1024) issues.push(`over 40 MB: ${path.basename(f)}`);
    }
    const hidden = g.categories.filter((c) => allowed.length && !allowed.includes(c));
    const listing = g.extras.filter((e) => !e.device).map((e) => e.name);
    if (issues.length) problems++;
    const devCount = Object.entries(
      g.extras.filter((e) => e.device).reduce<Record<string, number>>((m, e) => ((m[e.device!] = (m[e.device!] ?? 0) + 1), m), {}),
    ).map(([d, n]) => (n > 1 ? `${d}x${n}` : d));
    console.log(
      `${issues.length ? "!!" : "ok"} [${g.collection}] ${g.name} | main: ${g.mainName || "-"} | ${devCount.join(", ")}` +
        (listing.length ? ` | extra(no device): ${listing.join("; ")}` : "") +
        (g.skipped.length ? ` | skipped copies: ${g.skipped.join("; ")}` : "") +
        (hidden.length ? ` | not shown on: ${hidden.join(", ")}` : "") +
        note +
        (issues.length ? ` | ${issues.join("; ")}` : ""),
    );
  }
  console.log(`\n${designs.length} designs, ${items.length} files; ${problems} with problems`);
  console.log([...byColl].map(([c, n]) => `${c}: ${n}`).join(", "));
  if (rest.length) console.log(`NOT IN A <skin type>/<design>/ FOLDER (${rest.length}):\n  ${rest.map((r) => r.path).join("\n  ")}`);
  await db.$disconnect();
}
main();
