import "server-only";
import { db } from "@/lib/db";
import { UNCATEGORISED } from "@/lib/catalog-shared";
import { soldFor } from "@/lib/designs";

/**
 * "My Shop" - the dashboard laid out the way the shop is.
 *
 * The shop is folders: a category (Lens), its collections (Solid
 * Pattern, Texture) and the designs in each (Black Carbon Fiber). The
 * dashboard used to split that over Devices, Designs, Brands & models
 * and Prices, each with its own words, and the client could not see
 * how they joined up. These loaders feed three screens that mirror
 * the shop one level at a time, with the shop's own photos.
 */

export type ShopCategory = {
  slug: string;
  name: string;
  imageUrl: string | null;
  active: boolean;
  models: number;
  designs: number;
};

export async function getShopCategories(): Promise<ShopCategory[]> {
  const rows = await db.deviceCategory.findMany({
    where: { slug: { not: UNCATEGORISED } },
    orderBy: [{ position: "asc" }, { name: "asc" }],
    select: {
      slug: true,
      name: true,
      imageUrl: true,
      active: true,
      _count: { select: { models: true } },
    },
  });
  const designs = await Promise.all(
    rows.map((c) => db.design.count({ where: soldFor(c.slug) })),
  );
  return rows.map((c, i) => ({
    slug: c.slug,
    name: c.name,
    imageUrl: c.imageUrl,
    active: c.active,
    models: c._count.models,
    designs: designs[i],
  }));
}

export type ShopCollection = {
  slug: string;
  name: string;
  coverUrl: string | null;
  /** designs sold on this device, hidden ones included */
  designs: number;
  hidden: number;
};

export type ShopDevice = {
  slug: string;
  name: string;
  imageUrl: string | null;
  tagline: string | null;
  active: boolean;
  collections: ShopCollection[];
  /** collections that exist but are not offered on this device yet */
  otherCollections: { slug: string; name: string }[];
};

/** The tile photos chosen in My Shop for one category: collection -> url. */
export async function collectionTiles(device: string): Promise<Map<string, string>> {
  const prefix = `tile:${device}:`;
  const rows = await db.setting.findMany({ where: { key: { startsWith: prefix } } });
  return new Map(rows.map((r) => [r.key.slice(prefix.length), r.value]));
}

/** Is a collection offered on this device? An empty list means everywhere. */
export function collectionOn(deviceSlugs: string[], device: string) {
  return deviceSlugs.length === 0 || deviceSlugs.includes(device);
}

export async function getShopDevice(device: string): Promise<ShopDevice | null> {
  const category = await db.deviceCategory.findUnique({
    where: { slug: device },
    select: { slug: true, name: true, imageUrl: true, tagline: true, active: true },
  });
  if (!category || category.slug === UNCATEGORISED) return null;

  const [collections, designs, tiles] = await Promise.all([
    db.designCategory.findMany({ orderBy: { position: "asc" } }),
    db.design.findMany({
      where: soldFor(device),
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: {
        categorySlug: true,
        active: true,
        imageUrl: true,
        media: {
          where: { deviceSlug: device, role: { not: "CUT_LAYOUT" } },
          orderBy: [{ role: "asc" }, { position: "asc" }],
          take: 1,
          select: { url: true },
        },
      },
    }),
    collectionTiles(device),
  ]);

  const mine = collections.filter((c) => {
    if (c.deviceSlugs.length) return c.deviceSlugs.includes(device);
    // offered everywhere: only counts here once it has a design here
    return designs.some((d) => d.categorySlug === c.slug);
  });

  return {
    ...category,
    collections: mine.map((c) => {
      const inIt = designs.filter((d) => d.categorySlug === c.slug);
      const shown = inIt.filter((d) => d.active);
      const pick = (list: typeof inIt) =>
        list.find((d) => d.media.length)?.media[0].url ?? list.find((d) => d.imageUrl)?.imageUrl;
      return {
        slug: c.slug,
        name: c.name,
        // The photo the admin chose for this collection here comes first.
        coverUrl: tiles.get(c.slug) ?? pick(shown) ?? pick(inIt) ?? null,
        designs: inIt.length,
        hidden: inIt.length - shown.length,
      };
    }),
    otherCollections: collections
      .filter((c) => !mine.some((m) => m.slug === c.slug))
      .map((c) => ({ slug: c.slug, name: c.name })),
  };
}

export type ShopDesign = {
  id: string;
  name: string;
  /** the design on this device, else its own photo */
  photoUrl: string | null;
  active: boolean;
  /** other categories it is also sold on */
  alsoOn: string[];
};

export type ShopCollectionPage = {
  device: { slug: string; name: string };
  collection: { slug: string; name: string };
  designs: ShopDesign[];
};

export async function getShopCollection(
  device: string,
  collection: string,
): Promise<ShopCollectionPage | null> {
  const [category, kind] = await Promise.all([
    db.deviceCategory.findUnique({ where: { slug: device }, select: { slug: true, name: true } }),
    db.designCategory.findUnique({ where: { slug: collection }, select: { slug: true, name: true, deviceSlugs: true } }),
  ]);
  if (!category || !kind) return null;

  const [rows, names] = await Promise.all([
    db.design.findMany({
      where: { categorySlug: collection, ...soldFor(device) },
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        imageUrl: true,
        active: true,
        deviceSlugs: true,
        media: {
          where: { deviceSlug: device, role: { not: "CUT_LAYOUT" } },
          orderBy: [{ role: "asc" }, { position: "asc" }],
          take: 1,
          select: { url: true },
        },
      },
    }),
    db.deviceCategory.findMany({ select: { slug: true, name: true } }),
  ]);
  const label = new Map(names.map((n) => [n.slug, n.name]));
  const everywhere = kind.deviceSlugs.length ? kind.deviceSlugs : names.map((n) => n.slug);

  return {
    device: category,
    collection: { slug: kind.slug, name: kind.name },
    designs: rows.map((d) => ({
      id: d.id,
      name: d.name,
      photoUrl: d.media[0]?.url ?? d.imageUrl,
      active: d.active,
      alsoOn: (d.deviceSlugs.length ? d.deviceSlugs : everywhere)
        .filter((s) => s !== device && s !== UNCATEGORISED)
        .map((s) => label.get(s) ?? s),
    })),
  };
}
