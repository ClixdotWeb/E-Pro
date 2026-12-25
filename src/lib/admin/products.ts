import "server-only";
import { db } from "@/lib/db";
import { UNCATEGORISED } from "@/lib/catalog-shared";
import { skuFor, slugify, toPaise } from "./util";

/**
 * Saving a product from the dashboard.
 *
 * The old version rebuilt every row's device model from its name, as
 * "<category>-<name>" with the column label as the brand. Imported
 * models are slugged "<category>-<brand>-<name>", so saving an
 * imported product made a duplicate of every model under a brand
 * called "Coverage" or "Material" - about a thousand for one phone
 * product - and those showed on the shop as a brand.
 *
 * Now a row that already exists is updated in place and its model is
 * never touched, and a new row must name a model that already exists
 * in the category. Models are created on the Models page, nowhere else.
 */

export type ProductStatusInput = "draft" | "active" | "archived";

export type VariantInput = {
  /** existing Variant id, or a throwaway key for a new row */
  id: string;
  /** set when the row was picked from the model list */
  deviceModelId?: string;
  title: string;
  /** "" for a one-piece skin, TOP / INSIDE / BOTTOM for a laptop part */
  portion?: string;
  price: string;
  stock: string;
  sku: string;
};

export type ProductInput = {
  slug: string;
  title: string;
  description: string;
  category: string;
  finish: string;
  status: ProductStatusInput;
  variants: VariantInput[];
};

export type SaveResult =
  | { ok: true; message: string; slug: string }
  | { ok: false; message: string };

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

const STATUS = { draft: "DRAFT", active: "ACTIVE", archived: "ARCHIVED" } as const;

/**
 * A SKU nobody has. Built from the product's own slug (unique per
 * product) rather than its material: two products in one material -
 * "Lens Skins - Printed Skin" and a new printed product - would
 * otherwise mint the same code for the same lens and the save failed.
 */
async function freeSku(tx: Tx, base: string): Promise<string> {
  let sku = base;
  for (let n = 2; await tx.variant.findUnique({ where: { sku }, select: { id: true } }); n++)
    sku = `${base.slice(0, 60)}-${n}`;
  return sku;
}

export async function saveProductCore(
  input: ProductInput,
  mode: "new" | "edit",
): Promise<SaveResult> {
  const title = input.title.trim();
  if (!title) return { ok: false, message: "A product needs a name." };

  const rows = input.variants.filter((v) => v.title.trim() || v.price.trim());
  if (rows.length === 0)
    return { ok: false, message: "Add at least one model with a price." };
  if (rows.some((v) => !v.price.trim()))
    return { ok: false, message: "Every model needs a price." };

  const status = STATUS[input.status] ?? "DRAFT";
  const baseSlug = slugify(input.slug || title);
  if (!baseSlug) return { ok: false, message: "That name cannot become a link." };
  let slug = baseSlug;

  const categorySlug = input.category || UNCATEGORISED;
  const category = await db.deviceCategory.findUnique({ where: { slug: categorySlug } });
  if (!category) return { ok: false, message: `No category called "${categorySlug}".` };

  if (mode === "new") {
    // The link is not editable, so a taken name gets the next free one.
    for (let n = 2; await db.product.findUnique({ where: { slug } }); n++)
      slug = `${baseSlug}-${n}`;
  } else if (!(await db.product.findUnique({ where: { slug }, select: { id: true } }))) {
    return { ok: false, message: "That product is gone." };
  }

  // Resolve every new row to an existing model before writing anything,
  // so a typo cannot leave half a product saved.
  const existing =
    mode === "edit"
      ? await db.variant.findMany({
          where: { product: { slug } },
          select: { id: true },
        })
      : [];
  const existingIds = new Set(existing.map((v) => v.id));

  type Resolved = { row: VariantInput; modelId: string; modelSlug: string; portion: string };
  const fresh: Resolved[] = [];
  for (const row of rows) {
    if (existingIds.has(row.id)) continue;

    const name = row.title.trim();
    const candidates = row.deviceModelId
      ? await db.deviceModel.findMany({
          where: { id: row.deviceModelId, categoryId: category.id },
          select: { id: true, slug: true, brand: true, name: true, portions: true },
        })
      : await db.deviceModel.findMany({
          where: { categoryId: category.id },
          select: { id: true, slug: true, brand: true, name: true, portions: true },
        }).then((all) => {
          const want = name.toLowerCase();
          return all.filter(
            (m) =>
              m.name.toLowerCase() === want ||
              `${m.brand} ${m.name}`.toLowerCase() === want,
          );
        });

    if (candidates.length === 0)
      return {
        ok: false,
        message: `"${name}" is not a model in ${category.name}. Add it under Brands & models first, then pick it here.`,
      };
    if (candidates.length > 1)
      return {
        ok: false,
        message: `"${name}" matches ${candidates.length} models in ${category.name}. Type the brand too, e.g. "${candidates[0].brand} ${candidates[0].name}".`,
      };

    const m = candidates[0];
    const portion = (row.portion ?? "").toUpperCase();
    if (portion && !m.portions.includes(portion))
      return {
        ok: false,
        message: `${m.brand} ${m.name} has no ${portion.toLowerCase()} part. Set its parts under Brands & models.`,
      };
    fresh.push({ row, modelId: m.id, modelSlug: m.slug, portion });
  }

  // All or nothing: a failure on row 900 must not leave the product
  // renamed with half its prices saved.
  const kept = await db.$transaction(
    async (tx) => {
      const product = await tx.product.upsert({
        where: { slug },
        update: {
          title,
          description: input.description.trim() || null,
          finish: input.finish || null,
          status,
        },
        create: {
          slug,
          title,
          description: input.description.trim() || null,
          finish: input.finish || null,
          status,
          tags: [],
        },
      });

      const keptIds: string[] = [];

      // Existing rows: price, stock and code only. The model stays put.
      for (const row of rows) {
        if (!existingIds.has(row.id)) continue;
        const stock = Math.max(0, Math.round(Number(row.stock) || 0));
        await tx.variant.update({
          where: { id: row.id },
          data: {
            priceInPaise: toPaise(row.price),
            stock,
            active: stock > 0,
            ...(row.sku.trim() ? { sku: row.sku.trim() } : {}),
          },
        });
        keptIds.push(row.id);
      }

      for (const { row, modelId, modelSlug, portion } of fresh) {
        const stock = Math.max(0, Math.round(Number(row.stock) || 0));
        const data = {
          priceInPaise: toPaise(row.price),
          stock,
          active: stock > 0,
        };
        const saved = await tx.variant.upsert({
          where: {
            productId_deviceModelId_portion: {
              productId: product.id,
              deviceModelId: modelId,
              portion,
            },
          },
          update: data,
          create: {
            ...data,
            productId: product.id,
            deviceModelId: modelId,
            portion,
            sku: row.sku.trim() || (await freeSku(tx, skuFor(slug, modelSlug, portion))),
          },
        });
        keptIds.push(saved.id);
      }

      // Rows removed in the form go too - but only ones nobody ordered.
      const orphans = await tx.variant.findMany({
        where: { productId: product.id, id: { notIn: keptIds } },
        select: { id: true, _count: { select: { orderItems: true } } },
      });
      const deletable = orphans.filter((o) => o._count.orderItems === 0);
      if (deletable.length)
        await tx.variant.deleteMany({ where: { id: { in: deletable.map((o) => o.id) } } });
      const kept = orphans.length - deletable.length;
      return kept;
    },
    { timeout: 120_000, maxWait: 10_000 },
  );

  return {
    ok: true,
    slug,
    message:
      kept > 0
        ? `Saved. ${kept} model${kept === 1 ? "" : "s"} could not be removed — on a past order.`
        : mode === "new"
          ? "Product added."
          : "Saved.",
  };
}
