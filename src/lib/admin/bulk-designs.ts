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
};

export type BulkCheck = { key: string; problems: string[]; slug: string };

/** Our own storage only - a URL from the browser must not point anywhere. */
export function isOwnUpload(url: string): boolean {
  return url.startsWith("/uploads/") || url.startsWith("https://res.cloudinary.com/");
}

export async function checkBulkDesigns(rows: BulkDesignRow[]): Promise<BulkCheck[]> {
  const [collections, categories, existing] = await Promise.all([
    db.designCategory.findMany({ select: { slug: true } }),
    db.deviceCategory.findMany({ select: { slug: true } }),
    db.design.findMany({ select: { slug: true } }),
  ]);
  const collectionSet = new Set(collections.map((c) => c.slug));
  const categorySet = new Set(categories.map((c) => c.slug));
  const taken = new Set(existing.map((d) => d.slug));
  const inBatch = new Map<string, number>();
  for (const r of rows) {
    const s = slugify(r.name);
    inBatch.set(s, (inBatch.get(s) ?? 0) + 1);
  }

  return rows.map((r) => {
    const problems: string[] = [];
    const slug = slugify(r.name);
    if (!r.name.trim() || !slug) problems.push("needs a name");
    else if (taken.has(slug)) problems.push("a design with this name already exists");
    else if ((inBatch.get(slug) ?? 0) > 1) problems.push("this name is used twice in the batch");
    if (!r.collection) problems.push("no collection");
    else if (!collectionSet.has(r.collection)) problems.push(`no collection called "${r.collection}"`);
    if (!r.categories.length) problems.push("no category picked");
    for (const c of r.categories)
      if (!categorySet.has(c)) problems.push(`no category called "${c}"`);
    for (const e of r.extras ?? [])
      if (!MEDIA_ROLES.includes(e.role as MediaRoleName)) problems.push(`unknown photo role "${e.role}"`);
    return { key: r.key, problems, slug };
  });
}

export type BulkDesignWrite = BulkDesignRow & {
  imageUrl: string;
  media: { url: string; role: MediaRoleName; deviceSlug?: string | null }[];
};

export async function createBulkDesign(
  row: BulkDesignWrite,
): Promise<{ ok: true; slug: string } | { ok: false; message: string }> {
  const [check] = await checkBulkDesigns([row]);
  if (check.problems.length) return { ok: false, message: check.problems.join("; ") };
  if (!isOwnUpload(row.imageUrl) || row.media.some((m) => !isOwnUpload(m.url)))
    return { ok: false, message: "a photo did not come from this shop's uploads" };
  const known = new Set(
    (await db.deviceCategory.findMany({ select: { slug: true } })).map((c) => c.slug),
  );
  if (row.media.some((m) => m.deviceSlug && !known.has(m.deviceSlug)))
    return { ok: false, message: "a photo names an unknown category" };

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
