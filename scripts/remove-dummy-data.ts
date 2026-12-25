/**
 * Removes the sample data the shop was set up with, so the client only
 * sees their own things: the test order, the sample laptops, the sample
 * designs, the "dummy product" device and the old stock skin-type photos.
 *
 *   npx tsx --conditions=react-server scripts/remove-dummy-data.ts [--apply]
 *
 * Dry run by default. Everything is deleted in one transaction.
 */
import "dotenv/config";
import { db } from "../src/lib/db";
import { modelSlug } from "../src/lib/admin/util";

const apply = process.argv.includes("--apply");

const TEST_ORDERS = ["EPRO-1001"];
const SAMPLE_LAPTOPS: [string, string][] = [
  ["Apple", "MacBook Air 13 (M2)"],
  ["Apple", "MacBook Pro 14 (M3)"],
  ["HP", "Pavilion 15"],
  ["Dell", "Inspiron 15 3520"],
  ["Lenovo", "LOQ 15"],
  ["Asus", "TUF Gaming F15"],
];
const SAMPLE_DESIGNS = ["Neon Dragon", "Embosse", "Forged Carbon"];
const EMPTY_DEVICES = ["dummy-product", "uncategorised"];

async function main() {
  console.log(`database: ${new URL(process.env.DATABASE_URL ?? "").host} | ${apply ? "APPLY" : "dry run"}`);

  const orders = await db.order.findMany({ where: { orderNumber: { in: TEST_ORDERS } }, select: { id: true, orderNumber: true, email: true } });
  const allOrders = await db.order.count();
  const models = await db.deviceModel.findMany({
    where: { slug: { in: SAMPLE_LAPTOPS.map(([b, n]) => modelSlug("laptop", b, n)) } },
    select: { id: true, brand: true, name: true, _count: { select: { variants: true } } },
  });
  const modelIds = models.map((m) => m.id);
  const designs = await db.design.findMany({ where: { name: { in: SAMPLE_DESIGNS }, active: false }, select: { id: true, name: true } });
  const devices = await db.deviceCategory.findMany({
    where: { slug: { in: EMPTY_DEVICES } },
    select: { id: true, slug: true, _count: { select: { models: true } } },
  });
  const emptyDevices = devices.filter((d) => d._count.models === 0);
  const cartItems = await db.cartItem.count({ where: { variant: { deviceModelId: { in: modelIds } } } });

  for (const o of orders) console.log(`order: ${o.orderNumber} (${o.email})`);
  for (const m of models) console.log(`laptop model: ${m.brand} ${m.name} (${m._count.variants} skins)`);
  console.log(`cart lines on those laptops: ${cartItems}`);
  for (const d of designs) console.log(`design: ${d.name}`);
  for (const d of devices) console.log(`device: ${d.slug} (${d._count.models} models)${d._count.models ? " - KEPT, has models" : ""}`);
  console.log(`skin type stock photos cleared: ${await db.designCategory.count({ where: { imageUrl: { startsWith: "/brand/" } } })}`);
  const resetCounter = orders.length > 0 && orders.length === allOrders;
  console.log(`order numbers restart at EPRO-1001: ${resetCounter}`);

  if (!apply) return;
  await db.$transaction(async (tx) => {
    await tx.order.deleteMany({ where: { id: { in: orders.map((o) => o.id) } } });
    if (resetCounter) await tx.counter.updateMany({ data: { value: 1000 } });
    await tx.cartItem.deleteMany({ where: { variant: { deviceModelId: { in: modelIds } } } });
    await tx.variant.deleteMany({ where: { deviceModelId: { in: modelIds } } });
    await tx.deviceModel.deleteMany({ where: { id: { in: modelIds } } });
    await tx.design.deleteMany({ where: { id: { in: designs.map((d) => d.id) } } });
    await tx.deviceCategory.deleteMany({ where: { id: { in: emptyDevices.map((d) => d.id) } } });
    await tx.designCategory.updateMany({ where: { imageUrl: { startsWith: "/brand/" } }, data: { imageUrl: null } });
  });
  console.log("done");
}

main().finally(() => db.$disconnect());
