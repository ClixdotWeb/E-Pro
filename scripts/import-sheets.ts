/**
 * Safe price-list import: adds and updates, never deletes.
 *
 *   npm run db:import:sheets                 dry run: reads data/, writes nothing
 *   npm run db:import:sheets -- --apply      write it
 *   npm run db:import:sheets -- --dir prisma/data --file "Lens final list.xlsx"
 *
 * Unlike prisma/import-xlsx.ts (which replaces the whole catalogue and
 * refuses once an order exists) this can run on a live shop:
 *
 *  - a model missing from the database is added; existing ones are
 *    never renamed or removed, even if the sheet no longer lists them
 *  - a priced cell sets that skin's price; an empty or zero cell
 *    leaves whatever the database has (a dashboard price is not wiped)
 *  - a phone YES adds the skin at no price (not buyable until priced);
 *    a NO never removes one
 *  - a product for a new category x material is created as DRAFT, so
 *    a new tier never goes on sale by itself at a borrowed price
 *  - every column heading must name a material in the Material table;
 *    one that does not is reported and skipped
 *
 * Reads .xlsx and .ods (the Charger list). Excel lock files (~$...)
 * and duplicate downloads ("... (1).xlsx") are skipped with a warning.
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { modelSlug, skuFor } from "../src/lib/admin/util";

const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const dirArg = args.indexOf("--dir");
const fileArg = args.indexOf("--file");
const DIR = path.resolve(dirArg >= 0 ? args[dirArg + 1] : "data");
const ONLY = fileArg >= 0 ? args[fileArg + 1] : null;

const CATEGORY_BY_FILE: [RegExp, string, "priced" | "yesno"][] = [
  [/^camera/i, "camera", "priced"],
  [/^lens/i, "lens", "priced"],
  [/^gimbal/i, "gimbal", "priced"],
  [/^phone/i, "phone", "yesno"],
  [/^charger/i, "charger", "priced"],
  [/^laptop/i, "laptop", "priced"],
];

/** Column heading (normalised) -> material slug. Typed by hand, so it drifts. */
const HEADING: Record<string, string> = {
  "printed skin": "printed-skin",
  "printed skins": "printed-skin",
  "variable lamination": "variable-lamination",
  "korean skin": "korean-skin",
  "korean skins": "korean-skin",
  "imported skin": "imported-skin",
  "imported skins": "imported-skin",
  "3m": "3m-skin",
  "3m skin": "3m-skin",
  "3m skins": "3m-skin",
  "carbon fibre": "carbon-fibre",
  "carbon fiber": "carbon-fibre",
  "full wrap": "full-wrap",
  "back with sides": "back-with-sides",
  "back only": "back-only",
};
const NOT_A_MATERIAL = new Set(["sl no", "slno", "model", ""]);

const norm = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

type Row = {
  file: string;
  category: string;
  brand: string;
  name: string;
  slug: string;
  /** material slug -> paise (0 = YES with no price) */
  cells: Map<string, number>;
};

const warnings: string[] = [];

function readFile(full: string, category: string, kind: "priced" | "yesno"): Row[] {
  const file = path.basename(full);
  const wb = XLSX.readFile(full);
  const out: Row[] = [];
  for (const sheet of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheet], {
      header: 1,
      blankrows: false,
      defval: "",
    });
    if (!rows.length) continue;
    const heading = rows[0].map((h) => norm(h).toLowerCase());
    const body = rows.slice(1).filter((r) => norm(r[1]) !== "");
    if (!body.length) continue;

    // "Sony", "Gimbal (2)" -> "Gimbal", "VIVO_&amp;_IQOO" -> "VIVO & IQOO"
    const brand = norm(
      sheet.replace(/&amp;/g, "&").replace(/_/g, " ").replace(/\s*\(\d+\)$/, ""),
    );
    if (/^(new|sheet)\b|^\d+$/i.test(brand)) {
      warnings.push(`${file} / ${sheet}: sheet name is not a brand - skipped (${body.length} rows)`);
      continue;
    }

    const columns: { index: number; material: string }[] = [];
    heading.forEach((h, index) => {
      if (index <= 1 || NOT_A_MATERIAL.has(h)) return;
      const material = HEADING[h];
      if (!material) warnings.push(`${file} / ${sheet}: unknown column "${h}" - skipped`);
      else columns.push({ index, material });
    });

    for (const r of body) {
      const name = norm(r[1]);
      const serial = norm(r[0]);
      const anyCell = r.slice(2).some((c) => norm(c) !== "");
      // Each phone sheet ends with whoever filled it in, typed as a model.
      if (!serial && !anyCell) {
        warnings.push(`${file} / ${sheet}: ignored "${name}" - no serial and nothing against it`);
        continue;
      }
      const cells = new Map<string, number>();
      for (const { index, material } of columns) {
        const cell = r[index];
        if (kind === "priced") {
          const rupees = typeof cell === "number" ? cell : Number(norm(cell));
          if (Number.isFinite(rupees) && rupees > 0) cells.set(material, Math.round(rupees * 100));
        } else if (norm(cell).toUpperCase() === "YES") {
          cells.set(material, 0);
        }
      }
      out.push({ file, category, brand, name, slug: modelSlug(category, brand, name), cells });
    }
  }
  return out;
}

async function main() {
  if (!fs.existsSync(DIR)) throw new Error(`No folder ${DIR}`);
  const files = fs
    .readdirSync(DIR)
    .filter((f) => /\.(xlsx|ods)$/i.test(f) && (!ONLY || f === ONLY));

  const rows: Row[] = [];
  const seenCategory = new Set<string>();
  for (const f of files.sort((a, b) => a.length - b.length)) {
    if (f.startsWith("~$")) {
      warnings.push(`${f}: Excel lock file - skipped`);
      continue;
    }
    const hit = CATEGORY_BY_FILE.find(([re]) => re.test(f));
    if (!hit) {
      warnings.push(`${f}: cannot tell which category it is for - skipped`);
      continue;
    }
    const [, category, kind] = hit;
    if (seenCategory.has(category)) {
      warnings.push(`${f}: a second ${category} list (duplicate download?) - skipped`);
      continue;
    }
    seenCategory.add(category);
    rows.push(...readFile(path.join(DIR, f), category, kind));
  }

  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  });
  const host = new URL(process.env.DATABASE_URL!).host;

  const [categories, materials] = await Promise.all([
    db.deviceCategory.findMany({ select: { id: true, slug: true, name: true } }),
    db.material.findMany({ select: { slug: true, name: true } }),
  ]);
  const catBySlug = new Map(categories.map((c) => [c.slug, c]));
  const matBySlug = new Map(materials.map((m) => [m.slug, m]));

  const plan = {
    newModels: 0,
    newProducts: new Set<string>(),
    newSkins: 0,
    priceChanges: [] as string[],
    unchanged: 0,
    keptDbPrice: 0,
  };

  // Duplicate rows inside the sheets (same model twice): first wins.
  const unique = new Map<string, Row>();
  for (const r of rows) {
    if (unique.has(r.slug)) warnings.push(`${r.file}: "${r.brand} ${r.name}" listed twice - first kept`);
    else unique.set(r.slug, r);
  }

  const existingModels = new Map(
    (
      await db.deviceModel.findMany({
        where: { slug: { in: [...unique.keys()] } },
        select: { id: true, slug: true },
      })
    ).map((m) => [m.slug, m.id]),
  );
  const products = new Map(
    (await db.product.findMany({ select: { id: true, slug: true } })).map((p) => [p.slug, p.id]),
  );
  const variants = new Map(
    (
      await db.variant.findMany({
        where: { portion: "" },
        select: { id: true, productId: true, deviceModelId: true, priceInPaise: true },
      })
    ).map((v) => [`${v.productId}|${v.deviceModelId}`, v]),
  );
  const skus = new Set((await db.variant.findMany({ select: { sku: true } })).map((v) => v.sku));

  for (const r of unique.values()) {
    const category = catBySlug.get(r.category);
    if (!category) {
      warnings.push(`${r.file}: no "${r.category}" category in the database - row skipped`);
      continue;
    }

    let modelId = existingModels.get(r.slug) ?? null;
    if (!modelId) {
      plan.newModels++;
      if (APPLY) {
        modelId = (
          await db.deviceModel.create({
            data: { slug: r.slug, brand: r.brand, name: r.name, categoryId: category.id },
            select: { id: true },
          })
        ).id;
        existingModels.set(r.slug, modelId);
      }
    }

    for (const [material, paise] of r.cells) {
      const mat = matBySlug.get(material);
      if (!mat) {
        warnings.push(`${r.file}: material "${material}" is not in the Material table - add it in the dashboard first`);
        continue;
      }
      const productSlug = `${r.category}-skins-${material}`;
      let productId = products.get(productSlug) ?? null;
      if (!productId) {
        plan.newProducts.add(productSlug);
        if (APPLY) {
          productId = (
            await db.product.create({
              data: {
                slug: productSlug,
                title: `${category.name} Skins - ${mat.name}`,
                finish: material,
                status: "DRAFT",
                tags: [],
              },
              select: { id: true },
            })
          ).id;
          products.set(productSlug, productId);
        }
      }

      const existing = productId && modelId ? variants.get(`${productId}|${modelId}`) : undefined;
      if (existing) {
        if (paise <= 0) {
          plan.keptDbPrice++;
        } else if (existing.priceInPaise !== paise) {
          plan.priceChanges.push(
            `${r.brand} ${r.name} / ${mat.name}: ₹${existing.priceInPaise / 100} -> ₹${paise / 100}`,
          );
          if (APPLY)
            await db.variant.update({ where: { id: existing.id }, data: { priceInPaise: paise } });
        } else {
          plan.unchanged++;
        }
        continue;
      }

      plan.newSkins++;
      if (APPLY && productId && modelId) {
        let sku = skuFor(material, r.slug);
        for (let n = 2; skus.has(sku); n++) sku = `${sku.slice(0, 60)}-${n}`;
        skus.add(sku);
        const v = await db.variant.create({
          data: {
            productId,
            deviceModelId: modelId,
            sku,
            priceInPaise: paise,
            stock: paise > 0 ? 10 : 0,
            active: paise > 0,
          },
          select: { id: true, productId: true, deviceModelId: true, priceInPaise: true },
        });
        variants.set(`${productId}|${modelId}`, v);
      }
    }
  }

  const unlisted = await db.deviceModel.count({
    where: {
      category: { slug: { in: [...seenCategory] } },
      slug: { notIn: [...unique.keys()] },
    },
  });

  console.log(`${APPLY ? "APPLIED" : "DRY RUN (nothing written)"} against ${host}`);
  console.log(`Files: ${files.join(", ") || "(none)"}`);
  console.log(`Rows read: ${rows.length} (${unique.size} distinct models)`);
  console.log(`  new models:        ${plan.newModels}`);
  console.log(`  new products:      ${plan.newProducts.size}${plan.newProducts.size ? ` (${[...plan.newProducts].join(", ")}) - created as DRAFT` : ""}`);
  console.log(`  new skins:         ${plan.newSkins}`);
  console.log(`  price changes:     ${plan.priceChanges.length}`);
  for (const c of plan.priceChanges.slice(0, 15)) console.log(`      ${c}`);
  if (plan.priceChanges.length > 15) console.log(`      … and ${plan.priceChanges.length - 15} more`);
  console.log(`  unchanged:         ${plan.unchanged}`);
  console.log(`  kept DB price (sheet had none): ${plan.keptDbPrice}`);
  console.log(`  in DB, not in these sheets (left alone): ${unlisted}`);
  if (warnings.length) {
    console.log(`Warnings (${warnings.length}):`);
    for (const w of warnings.slice(0, 40)) console.log(`  - ${w}`);
    if (warnings.length > 40) console.log(`  … and ${warnings.length - 40} more`);
  }
  if (!APPLY) console.log("\nRun again with --apply to write this.");
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
