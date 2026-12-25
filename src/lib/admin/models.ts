import "server-only";
import { db } from "@/lib/db";
import { modelSlug, PORTIONS, skuFor, toPaise } from "./util";

/**
 * Adding a device model, and what it can be bought in.
 *
 * The old version gave a new model every product its category had
 * ever sold - archived ones included - at the price most siblings
 * carried. For phones that is right; for a lens it is a guess, since a
 * 600mm lens and a pancake do not cost the same. So the dashboard now
 * says where the prices come from:
 *
 *   copy  - from a model the admin names as the closest match
 *   base  - one price per material (and per part, for a laptop)
 *   none  - the model goes on the site with nothing to buy yet
 *
 * Archived products are never offered. Designs need nothing: they are
 * matched to categories, so a new model shows in them at once.
 */

export type NewModelPricing =
  | { mode: "none" }
  | { mode: "copy"; fromModelId: string }
  /** key: productId, or "productId:PORTION" for a laptop part; value in rupees */
  | { mode: "base"; prices: Record<string, string> };

export type NewModelInput = {
  category: string;
  brand: string;
  name: string;
  /** laptops only: which of TOP / INSIDE / BOTTOM this model has */
  portions?: string[];
  layoutDiagramUrl?: string | null;
  pricing: NewModelPricing;
  /** stock for each new skin; defaults to 10 */
  stock?: number;
};

export type NewModelResult =
  | { ok: true; message: string; slug: string; id: string; added: number }
  | { ok: false; message: string };

/** Products a category sells now (not archived), for the price form. */
export async function productsForCategory(category: string) {
  return db.product.findMany({
    where: {
      status: { not: "ARCHIVED" },
      OR: [
        { variants: { some: { deviceModel: { category: { slug: category } } } } },
        // A material whose models were all deleted still belongs to its
        // device by name ("laptop-skins-printed-skin"), so the first new
        // model can be priced in it again.
        { variants: { none: {} }, slug: { startsWith: `${category}-` } },
      ],
    },
    orderBy: { title: "asc" },
    select: { id: true, title: true, finish: true, status: true },
  });
}

export async function createDeviceModelCore(input: NewModelInput): Promise<NewModelResult> {
  const brand = input.brand.trim();
  const name = input.name.trim();
  if (!brand) return { ok: false, message: "Which brand is it?" };
  if (!name) return { ok: false, message: "The model needs a name." };

  const category = await db.deviceCategory.findUnique({
    where: { slug: input.category },
    select: { id: true, slug: true, name: true },
  });
  if (!category) return { ok: false, message: "No such category." };

  const portions = PORTIONS.filter((p) => (input.portions ?? []).includes(p));
  const slug = modelSlug(category.slug, brand, name);
  if (await db.deviceModel.findUnique({ where: { slug }, select: { id: true } }))
    return { ok: false, message: `${brand} ${name} is already there.` };

  const stock = Math.max(0, Math.round(input.stock ?? 10));

  // Work out every skin first, then write, so a bad price leaves nothing.
  type Plan = { productId: string; finish: string; portion: string; priceInPaise: number };
  const plan: Plan[] = [];
  const parts = portions.length ? [...portions] : [""];

  if (input.pricing.mode === "copy") {
    const from = await db.deviceModel.findFirst({
      where: { id: input.pricing.fromModelId, categoryId: category.id },
      select: {
        variants: {
          where: { product: { status: { not: "ARCHIVED" } }, priceInPaise: { gt: 0 } },
          select: { productId: true, portion: true, priceInPaise: true, product: { select: { finish: true, slug: true } } },
        },
      },
    });
    if (!from) return { ok: false, message: "Pick a model from the same category to copy." };
    for (const v of from.variants) {
      if (!parts.includes(v.portion)) continue;
      plan.push({
        productId: v.productId,
        finish: v.product.finish ?? v.product.slug,
        portion: v.portion,
        priceInPaise: v.priceInPaise,
      });
    }
  } else if (input.pricing.mode === "base") {
    const sold = await productsForCategory(category.slug);
    const allowed = new Map(sold.map((p) => [p.id, p]));
    for (const [key, rupees] of Object.entries(input.pricing.prices)) {
      if (!String(rupees).trim()) continue;
      const [productId, portion = ""] = key.split(":");
      const p = allowed.get(productId);
      if (!p) return { ok: false, message: "One of those products is archived or not in this category." };
      if (!parts.includes(portion))
        return { ok: false, message: `This model has no ${portion.toLowerCase() || "single-piece"} skin.` };
      const priceInPaise = toPaise(rupees);
      if (priceInPaise <= 0) return { ok: false, message: `Check the price for ${p.title}.` };
      plan.push({ productId, finish: p.finish ?? productId, portion, priceInPaise });
    }
  }

  // The model and its skins together, or neither.
  const model = await db.$transaction(async (tx) => {
      const model = await tx.deviceModel.create({
        data: {
          slug,
          brand,
          name,
          categoryId: category.id,
          portions,
          layoutDiagramUrl: input.layoutDiagramUrl || null,
        },
        select: { id: true },
      });

      for (const p of plan) {
        await tx.variant.create({
          data: {
            productId: p.productId,
            deviceModelId: model.id,
            portion: p.portion,
            sku: skuFor(p.finish, slug, p.portion),
            priceInPaise: p.priceInPaise,
            stock,
            active: stock > 0,
          },
        });
      }
    return model;
  });

  return {
    ok: true,
    id: model.id,
    slug,
    added: plan.length,
    message:
      plan.length > 0
        ? `${brand} ${name} added with ${plan.length} skin${plan.length === 1 ? "" : "s"}.`
        : `${brand} ${name} added. Give it prices on the Prices page before it can be bought.`,
  };
}
