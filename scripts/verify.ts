/**
 * Database assertions for the dashboard fixes. Local database only.
 *
 *   npm run test:db
 *
 * Refuses to run unless DATABASE_URL points at localhost: it writes
 * (and then removes) test rows, and saves a real imported product.
 */
import "dotenv/config";
import { db } from "../src/lib/db";
import { saveProductCore, type ProductInput } from "../src/lib/admin/products";
import { createDeviceModelCore } from "../src/lib/admin/models";
import { checkBulkDesigns } from "../src/lib/admin/bulk-designs";
import { reservedCollectionSlugs } from "../src/lib/taxonomy";
import { getCollection, getDesignPage } from "../src/lib/designs";
import { getProductBySlug } from "../src/lib/catalog";

const host = new URL(process.env.DATABASE_URL ?? "").hostname;
if (!["localhost", "127.0.0.1"].includes(host)) {
  console.error(`Refusing to run against ${host}: local database only.`);
  process.exit(1);
}

let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!ok) failed++;
}

const FAKE_BRANDS = ["Coverage", "Material", "Model", "Option"];
const counts = async () => ({
  models: await db.deviceModel.count(),
  fake: await db.deviceModel.count({ where: { brand: { in: FAKE_BRANDS } } }),
  variants: await db.variant.count(),
});

/** What the edit page hands the form for a product, as the form sends it back. */
async function asEdited(slug: string, status: ProductInput["status"]): Promise<ProductInput> {
  const p = await getProductBySlug(slug);
  if (!p) throw new Error(`no product ${slug}`);
  return {
    slug: p.slug,
    title: p.title,
    description: p.description,
    category: p.category ?? "",
    finish: p.finish ?? "",
    status,
    variants: p.variants.map((v) => ({
      id: v.id,
      deviceModelId: v.deviceModelId,
      portion: v.portion,
      title: v.title,
      price: String(v.priceInPaise / 100),
      stock: String(v.stock),
      sku: v.sku,
    })),
  };
}

async function main() {
  // Leftovers from an interrupted run.
  await db.product.deleteMany({ where: { title: { startsWith: "zz Test" } } });
  await db.variant.deleteMany({ where: { deviceModel: { brand: "Zztest" } } });
  await db.deviceModel.deleteMany({ where: { brand: "Zztest" } });

  /* 1. saving an imported product creates no models and no fake brands */
  for (const slug of ["phone-skins-back-only", "lens-skins-printed-skin"]) {
    const before = await counts();
    const input = await asEdited(slug, "active");
    const started = Date.now();
    const r = await saveProductCore(input, "edit");
    const after = await counts();
    check(`save imported "${slug}" succeeds`, r.ok, r.message);
    check(
      `save "${slug}": 0 new models, 0 fake brands, variants unchanged`,
      after.models === before.models && after.fake === 0 && after.variants === before.variants,
      `models ${before.models}->${after.models}, fake ${after.fake}, variants ${before.variants}->${after.variants}, ${input.variants.length} rows in ${Date.now() - started}ms`,
    );
  }

  /* 2. a new row must name an existing model */
  {
    const before = await counts();
    const r = await saveProductCore(
      {
        slug: "",
        title: "zz Test Invented Model",
        description: "",
        category: "lens",
        finish: "printed-skin",
        status: "draft",
        variants: [{ id: "new1", title: "Totally Made Up 999mm", price: "100", stock: "1", sku: "" }],
      },
      "new",
    );
    const after = await counts();
    check("unknown model on a new row is refused", !r.ok, r.ok ? "saved!" : r.message);
    check("refused save wrote no model and no product", after.models === before.models &&
      !(await db.product.findFirst({ where: { title: "zz Test Invented Model" } })));
  }

  /* 3. status is preserved: archived stays archived, draft stays draft */
  {
    const archived = await db.product.findFirst({ where: { status: "ARCHIVED" }, select: { slug: true } });
    if (archived) {
      const r = await saveProductCore(await asEdited(archived.slug, "archived"), "edit");
      const now = await db.product.findUnique({ where: { slug: archived.slug }, select: { status: true } });
      check(`archived "${archived.slug}" stays ARCHIVED after save`, r.ok && now?.status === "ARCHIVED", now?.status);
    } else check("an archived product exists to test", false);

    const lensModel = await db.deviceModel.findFirst({ where: { category: { slug: "lens" } }, select: { id: true, name: true } });
    const made = await saveProductCore(
      {
        slug: "",
        title: "zz Test Draft Product",
        description: "",
        category: "lens",
        finish: "printed-skin",
        status: "draft",
        variants: [{ id: "n1", deviceModelId: lensModel!.id, title: lensModel!.name, price: "500", stock: "3", sku: "" }],
      },
      "new",
    );
    check("new draft product with a picked model saves", made.ok, made.message);
    if (made.ok) {
      const r = await saveProductCore(await asEdited(made.slug, "draft"), "edit");
      const now = await db.product.findUnique({ where: { slug: made.slug }, select: { status: true } });
      check("draft stays DRAFT after an edit save", r.ok && now?.status === "DRAFT", now?.status);
      await db.product.delete({ where: { slug: made.slug } });
    }
  }

  /* 4. a new model ignores archived products and shows in designs */
  {
    const from = await db.deviceModel.findFirst({
      where: {
        category: { slug: "lens" },
        variants: { some: { product: { status: "ARCHIVED" } } },
      },
      select: { id: true, variants: { select: { product: { select: { status: true } } } } },
    });
    const archivedOnSource = from?.variants.filter((v) => v.product.status === "ARCHIVED").length ?? 0;
    const r = await createDeviceModelCore({
      category: "lens",
      brand: "Zztest",
      name: "Zztest 50mm f/1.8",
      pricing: { mode: "copy", fromModelId: from!.id },
      stock: 5,
    });
    check("createDeviceModel (copy) succeeds", r.ok, r.message);
    if (r.ok) {
      const made = await db.variant.findMany({
        where: { deviceModelId: r.id },
        select: { stock: true, product: { select: { status: true } } },
      });
      check(
        "new model got no skins on archived products",
        made.every((v) => v.product.status !== "ARCHIVED") && archivedOnSource > 0,
        `source had ${archivedOnSource} archived, new model has ${made.length} skins`,
      );
      check("new model uses the chosen stock", made.every((v) => v.stock === 5));

      const lensDesign = await db.design.findFirst({
        where: { active: true, deviceSlugs: { has: "lens" } },
        select: { slug: true },
      });
      const page = lensDesign ? await getDesignPage(lensDesign.slug) : null;
      const listed = !!page?.brands.some((b) => b.models.some((m) => m.id === r.id));
      check(`new model appears in design "${lensDesign?.slug}" without editing it`, listed);

      const base = await createDeviceModelCore({
        category: "lens",
        brand: "Zztest",
        name: "Zztest 85mm",
        pricing: { mode: "base", prices: { "not-a-product": "999" } },
      });
      check("base price for a product outside the category is refused", !base.ok);

      await db.variant.deleteMany({ where: { deviceModelId: r.id } });
      await db.deviceModel.delete({ where: { id: r.id } });
    }
  }

  /* 5. laptop parts */
  {
    const laptop = await db.deviceCategory.findUnique({ where: { slug: "laptop" } });
    if (laptop) {
      const r = await createDeviceModelCore({
        category: "laptop",
        brand: "Zztest",
        name: "Zzbook 14",
        portions: ["TOP", "INSIDE"],
        pricing: { mode: "none" },
      });
      const m = r.ok ? await db.deviceModel.findUnique({ where: { id: r.id } }) : null;
      check("laptop model keeps its parts (no bottom)", JSON.stringify(m?.portions) === '["TOP","INSIDE"]', JSON.stringify(m?.portions));
      if (r.ok) await db.deviceModel.delete({ where: { id: r.id } });
    }
  }

  /* 6. bulk dry run */
  {
    const existing = await db.design.findFirst({ select: { name: true, categorySlug: true } });
    const res = await checkBulkDesigns([
      { key: "a", name: existing!.name, collection: existing!.categorySlug, categories: ["lens"] },
      { key: "b", name: "Zz Brand New Design", collection: existing!.categorySlug, categories: ["lens"] },
      { key: "c", name: "Zz Two", collection: "no-such-collection", categories: [] },
    ]);
    check("bulk: existing name is reported", res[0].problems.some((p) => p.includes("already exists")));
    check("bulk: good row passes", res[1].problems.length === 0, res[1].problems.join("; "));
    check("bulk: bad collection and no category reported", res[2].problems.length >= 2, res[2].problems.join("; "));
    check("bulk: dry run wrote nothing", !(await db.design.findFirst({ where: { name: "Zz Brand New Design" } })));
  }

  /* 7b. the collection's device list (client sheet) decides where a design is sold */
  {
    const printed = await db.design.findFirst({
      where: { categorySlug: "printed-designs", active: true },
      select: { slug: true },
    });
    if (printed) {
      const page = await getDesignPage(printed.slug);
      check(
        `printed design "${printed.slug}" is not sold for camera/lens/gimbal/drone`,
        !!page && !page.devices.some((d) => ["camera", "lens", "gimbal", "drone"].includes(d)) &&
          !page.brands.some((b) => b.category === "camera"),
        page?.devices.join(","),
      );
      const onCamera = await getCollection("printed-designs", "camera");
      check("printed designs collection is hidden on the camera page", onCamera === null);
    }
  }

  /* 7. reserved slugs */
  {
    const reserved = await reservedCollectionSlugs();
    check("collections cannot take category or material slugs", reserved.has("phone") && reserved.has("printed-skin"));
  }

  const leftovers =
    (await db.deviceModel.count({ where: { brand: "Zztest" } })) +
    (await db.product.count({ where: { title: { startsWith: "zz Test" } } }));
  check("test rows cleaned up", leftovers === 0);

  console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll checks passed");
  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});
