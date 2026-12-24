import "server-only";
import { db } from "@/lib/db";
import { slugify } from "./util";

/**
 * Bulk design upload: checks (the dry run) and the per-design write.
 *
 * The browser groups the files, uploads each one and then calls
 * createBulkDesign once per design, so a batch of 200 is 200 small
 * requests rather than one that times out. checkBulkDesigns runs the
 * same rules first without writing, so the admin sees every problem
 * before anything is saved.
 */

export const MEDIA_ROLES = ["MOCKUP", "CUT_LAYOUT", "LISTING"] as const;
export type MediaRoleName = (typeof MEDIA_ROLES)[number];

export type BulkDesignRow = {
  /** the row's key in the browser, echoed back with its problems */
  key: string;
  name: string;
  collection: string;
  categories: string[];
  /** extra files by role, counted here only for the check */
  extras?: { role: string }[];
  /**
   * From a skin type / design folder: a design of the same name in the
   * same collection is updated (its photos replaced) instead of refused.
   */
  replace?: boolean;
};

export type BulkCheck = {
  key: string;
  problems: string[];
  slug: string;
  /** an existing design that this row will update */
  update?: boolean;
};

/** Our own storage only - a URL from the browser must not point anywhere. */
export function isOwnUpload(url: string): boolean {
  return url.startsWith("/uploads/") || url.startsWith("https://res.cloudinary.com/");
}

export async function checkBulkDesigns(rows: BulkDesignRow[]): Promise<BulkCheck[]> {
  const [collections, categories, existing] = await Promise.all([
    db.designCategory.findMany({ select: { slug: true } }),
    db.deviceCategory.findMany({ select: { slug: true } }),
    db.design.findMany({ select: { slug: true, name: true, categorySlug: true } }),
  ]);
  const collectionSet = new Set(collections.map((c) => c.slug));
  const categorySet = new Set(categories.map((c) => c.slug));
  const taken = new Set(existing.map((d) => d.slug));
  const findExisting = (slug: string, name: string) =>
    existing.find((d) => d.slug === slug || d.name.trim().toLowerCase() === name.trim().toLowerCase());
  const inBatch = new Map<string, number>();
  for (const r of rows) {
    const s = slugify(r.name);
    inBatch.set(s, (inBatch.get(s) ?? 0) + 1);
  }

  return rows.map((r) => {
    const problems: string[] = [];
    let slug = slugify(r.name);
    let update = false;
    const found = slug ? findExisting(slug, r.name) : undefined;
    if (!r.name.trim() || !slug) problems.push("needs a name");
    else if (found && r.replace && found.categorySlug === r.collection) {
      update = true;
      slug = found.slug;
    } else if (found && r.replace)
      problems.push(`a design with this name is already in "${found.categorySlug}"`);
    else if (taken.has(slug)) problems.push("a design with this name already exists");
    else if ((inBatch.get(slug) ?? 0) > 1) problems.push("this name is used twice in the batch");
    if (!r.collection) problems.push("no collection");
    else if (!collectionSet.has(r.collection)) problems.push(`no collection called "${r.collection}"`);
    if (!r.categories.length) problems.push("no category picked");
    for (const c of r.categories)
      if (!categorySet.has(c)) problems.push(`no category called "${c}"`);
    for (const e of r.extras ?? [])
      if (!MEDIA_ROLES.includes(e.role as MediaRoleName)) problems.push(`unknown photo role "${e.role}"`);
    return { key: r.key, problems, slug, update };
  });
}

export type BulkDesignWrite = BulkDesignRow & {
  imageUrl: string;
  media: { url: string; role: MediaRoleName; deviceSlug?: string | null }[];
};

export async function createBulkDesign(
  row: BulkDesignWrite,
): Promise<{ ok: true; slug: string; updated?: boolean } | { ok: false; message: string }> {
  const [check] = await checkBulkDesigns([row]);
  if (check.problems.length) return { ok: false, message: check.problems.join("; ") };
  if (!isOwnUpload(row.imageUrl) || row.media.some((m) => !isOwnUpload(m.url)))
    return { ok: false, message: "a photo did not come from this shop's uploads" };
  const known = new Set(
    (await db.deviceCategory.findMany({ select: { slug: true } })).map((c) => c.slug),
  );
  if (row.media.some((m) => m.deviceSlug && !known.has(m.deviceSlug)))
    return { ok: false, message: "a photo names an unknown category" };

  // An existing design from a folder: the folder is the source of truth
  // for its photos and devices; name, slug, price and order stay.
  if (check.update) {
    const before = await db.design.findUnique({
      where: { slug: check.slug },
      select: { imageUrl: true, gallery: true, media: { select: { url: true } } },
    });
    await db.$transaction([
      db.mediaAsset.deleteMany({ where: { design: { slug: check.slug } } }),
      db.design.update({
        where: { slug: check.slug },
        data: {
          imageUrl: row.imageUrl,
          gallery: [],
          deviceSlugs: row.categories,
          media: {
            create: row.media.map((m, i) => ({
              url: m.url,
              role: m.role,
              deviceSlug: m.deviceSlug ?? null,
              position: i,
            })),
          },
        },
      }),
    ]);
    // The replaced photos are this design's own uploads; drop the
    // stored copies nothing points at any more, so a re-upload does
    // not leave the old set behind in the database.
    const fresh = new Set([row.imageUrl, ...row.media.map((m) => m.url)]);
    const old = [before?.imageUrl, ...(before?.gallery ?? []), ...(before?.media.map((m) => m.url) ?? [])]
      .filter((u): u is string => !!u && u.startsWith("/uploads/f/") && !fresh.has(u));
    for (const url of new Set(old)) {
      // Anything that can hold a photo link - past orders and carts
      // included, whose lines keep the design photo they were bought with.
      const like = `%${url}%`;
      const [{ n }] = await db.$queryRaw<{ n: number }[]>`
        select (
          (select count(*) from "Design" where "imageUrl" = ${url} or ${url} = any("gallery")) +
          (select count(*) from "MediaAsset" where "url" = ${url}) +
          (select count(*) from "DesignCategory" where "imageUrl" = ${url}) +
          (select count(*) from "DeviceCategory" where "imageUrl" = ${url}) +
          (select count(*) from "DeviceModel" where "layoutDiagramUrl" = ${url}) +
          (select count(*) from "Collection" where "imageUrl" = ${url}) +
          (select count(*) from "ProductImage" where "url" = ${url}) +
          (select count(*) from "OrderItem" where "imageUrl" = ${url} or "customData"::text like ${like}) +
          (select count(*) from "CartItem" where "customData"::text like ${like}) +
          (select count(*) from "Setting" where "value" like ${like})
        )::int as n`;
      if (n === 0)
        await db.storedFile.deleteMany({ where: { name: url.slice("/uploads/f/".length) } });
    }
    return { ok: true, slug: check.slug, updated: true };
  }

  const last = await db.design.findFirst({
    where: { categorySlug: row.collection },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  await db.design.create({
    data: {
      slug: check.slug,
      name: row.name.trim(),
      categorySlug: row.collection,
      deviceSlugs: row.categories,
      imageUrl: row.imageUrl,
      active: true,
      position: (last?.position ?? -1) + 1,
      media: {
        create: row.media.map((m, i) => ({
          url: m.url,
          role: m.role,
          deviceSlug: m.deviceSlug ?? null,
          position: i,
        })),
      },
    },
  });
  return { ok: true, slug: check.slug };
}
