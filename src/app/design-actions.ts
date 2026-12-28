"use server";

// No "server-only" here on purpose. A "use server" module already is
// server-only, and a client component importing an action from it
// gets a reference rather than the body - but pairing the two is the
// kind of thing that bites when the bundler changes its mind about
// which graph the module belongs to.
import { db } from "@/lib/db";
import { offersLogoCutout } from "@/lib/catalog-shared";
import { getMaterialLabels, getMaterials } from "@/lib/taxonomy";
import { PORTIONS, PORTION_LABEL } from "@/lib/admin/util";
import { getSettings, logoCutoutBrandsFrom } from "@/lib/settings";

/**
 * What we can cut for one device.
 *
 * Fetched when the customer picks their device rather than shipped
 * with the page: a design cut for phones has 1,033 devices and 2,400
 * options behind it, and all of it exists to show four lines.
 *
 * It answers for a device that cannot be bought too - out of stock,
 * unpriced - because "Back Only, not available for this one" is the
 * answer, and a silently shorter list is not.
 */

export type CoverageOption = {
  variantId: string;
  label: string;
  priceInPaise: number;
  available: boolean;
  reason: string | null;
  /** laptop part (TOP / INSIDE / BOTTOM); "" for a one-piece skin */
  portion: string;
};

export type DeviceCoverages = {
  deviceName: string;
  brand: string;
  category: string;
  /** "Coverage" for phones, "Material" for everything else */
  optionLabel: string;
  logoCutout: boolean;
  /** cutting layout to compare against before ordering, if any */
  layoutDiagramUrl: string | null;
  options: CoverageOption[];
};

/**
 * Where a finish sits: the Material table's own order (materials in
 * rising price, then coverages from most of the body to least), which
 * the dashboard can extend. Anything not in it sorts after, on price.
 */

export async function getCoveragesFor(
  deviceModelId: string,
): Promise<DeviceCoverages | null> {
  const model = await db.deviceModel.findFirst({
    where: { id: deviceModelId, active: true },
    select: {
      brand: true,
      name: true,
      layoutDiagramUrl: true,
      category: { select: { slug: true } },
      variants: {
        select: {
          id: true,
          portion: true,
          active: true,
          stock: true,
          priceInPaise: true,
          product: { select: { title: true, finish: true, status: true } },
        },
      },
    },
  });
  if (!model) return null;

  const category = model.category.slug;
  const logoBrands = logoCutoutBrandsFrom(await getSettings());
  const [labels, order] = await Promise.all([
    getMaterialLabels(),
    getMaterials().then((m) => m.map((x) => x.slug)),
  ]);
  const rank = new Map<string, number>();

  const options: CoverageOption[] = model.variants
    .filter((v) => v.product.status === "ACTIVE")
    .map((v) => {
      const finish = v.product.finish;
      const base =
        (finish && labels[finish]) ??
        v.product.title.replace(/^.*?-\s*/, "");
      // A laptop part is its own option: "Printed Skin · Top (lid)".
      const label = v.portion ? `${base} · ${PORTION_LABEL[v.portion] ?? v.portion}` : base;
      const i = finish ? order.indexOf(finish) : -1;
      rank.set(
        v.id,
        (i === -1 ? order.length : i) * 10 + Math.max(0, PORTIONS.indexOf(v.portion as never)),
      );

      const unpriced = v.priceInPaise <= 0;
      const soldOut = v.stock <= 0 || !v.active;

      return {
        variantId: v.id,
        label,
        priceInPaise: v.priceInPaise,
        available: !unpriced && !soldOut,
        reason: unpriced ? "N/A" : soldOut ? "Out of stock" : null,
        portion: v.portion,
      };
    })
    // The order the price lists are written in, which is the order
    // that reads: materials cheapest first, coverages most first.
    // Alphabetical put Imported Skin - the dearest - at the head of
    // every camera and lens page, so the first number a customer saw
    // was the worst one. Anything unpriced or sold out goes last
    // whatever its name.
    .sort(
      (a, b) =>
        Number(!a.available) - Number(!b.available) ||
        (rank.get(a.variantId) ?? 0) - (rank.get(b.variantId) ?? 0) ||
        a.priceInPaise - b.priceInPaise,
    );

  return {
    deviceName: model.name,
    brand: model.brand,
    category,
    optionLabel: category === "phone" ? "Coverage" : "Material",
    logoCutout: offersLogoCutout(category, model.brand, logoBrands),
    layoutDiagramUrl: model.layoutDiagramUrl,
    options,
  };
}
