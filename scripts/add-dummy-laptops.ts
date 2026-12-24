/**
 * Sample laptop models with Top / Inside / Bottom prices, so the laptop
 * flow can be shown before the client's real laptop list arrives.
 * Safe to run twice: existing models and skins are left alone.
 *
 *   npx tsx --conditions=react-server scripts/add-dummy-laptops.ts [--apply]
 *
 * Replace the prices later on the Pricing page (or delete the models).
 */
import "dotenv/config";
import { db } from "../src/lib/db";
import { createDeviceModelCore } from "../src/lib/admin/models";
import { saveProductCore, type ProductInput } from "../src/lib/admin/products";
import { getProductBySlug } from "../src/lib/catalog";
import { modelSlug } from "../src/lib/admin/util";

const apply = process.argv.includes("--apply");

const MODELS: [brand: string, name: string][] = [
  ["Apple", "MacBook Air 13 (M2)"],
  ["Apple", "MacBook Pro 14 (M3)"],
  ["HP", "Pavilion 15"],
  ["Dell", "Inspiron 15 3520"],
  ["Lenovo", "LOQ 15"],
  ["Asus", "TUF Gaming F15"],
];
const PRICE = { TOP: "999", INSIDE: "699", BOTTOM: "599" } as const;
const PRODUCT_SLUG = "laptop-skins-printed-skin";

async function main() {
  console.log(`database: ${new URL(process.env.DATABASE_URL ?? "").host} | ${apply ? "APPLY" : "dry run"}`);
  if (!(await db.deviceCategory.findUnique({ where: { slug: "laptop" } }))) throw new Error("no laptop category");

  // 1. the models, with all three parts
  const ids: { id: string; label: string }[] = [];
  for (const [brand, name] of MODELS) {
    const existing = await db.deviceModel.findUnique({ where: { slug: modelSlug("laptop", brand, name) }, select: { id: true } });
    if (existing) {
      console.log(`model exists: ${brand} ${name}`);
      ids.push({ id: existing.id, label: `${brand} ${name}` });
      continue;
    }
    if (!apply) {
      console.log(`would add model: ${brand} ${name} (Top, Inside, Bottom)`);
      continue;
    }
    const r = await createDeviceModelCore({
      category: "laptop",
      brand,
      name,
      portions: ["TOP", "INSIDE", "BOTTOM"],
      pricing: { mode: "none" },
    });
    if (!r.ok) throw new Error(r.message);
    console.log(`added model: ${brand} ${name}`);
    ids.push({ id: r.id, label: `${brand} ${name}` });
  }
  if (!apply) {
    console.log(`would add/extend product "${PRODUCT_SLUG}" with Top ${PRICE.TOP}, Inside ${PRICE.INSIDE}, Bottom ${PRICE.BOTTOM}`);
    await db.$disconnect();
    return;
  }

  // 2. one Printed Skin product for laptops, a skin per model and part
  const current = await getProductBySlug(PRODUCT_SLUG);
  const have = new Set(current?.variants.map((v) => `${v.deviceModelId}:${v.portion}`) ?? []);
  const fresh = ids.flatMap(({ id, label }) =>
    (["TOP", "INSIDE", "BOTTOM"] as const)
      .filter((p) => !have.has(`${id}:${p}`))
      .map((p, i) => ({ id: `new-${id}-${i}`, deviceModelId: id, portion: p, title: label, price: PRICE[p], stock: "10", sku: "" })),
  );
  const input: ProductInput = {
    slug: current?.slug ?? "",
    title: current?.title ?? "Laptop Skins - Printed Skin",
    description: current?.description ?? "",
    category: "laptop",
    finish: current?.finish ?? "printed-skin",
    status: "active",
    variants: [
      ...(current?.variants.map((v) => ({
        id: v.id,
        deviceModelId: v.deviceModelId,
        portion: v.portion,
        title: v.title,
        price: String(v.priceInPaise / 100),
        stock: String(v.stock),
        sku: v.sku,
      })) ?? []),
      ...fresh,
    ],
  };
  const r = await saveProductCore(input, current ? "edit" : "new");
  console.log(r.ok ? `product ${r.slug}: ${fresh.length} skins added` : `FAILED: ${r.message}`);
  if (!r.ok) process.exitCode = 1;
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});
