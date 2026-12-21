import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { CATEGORY_LABEL, FINISH_LABEL, UNCATEGORISED } from "@/lib/catalog-shared";

/**
 * Categories and materials, read from the database.
 *
 * Both used to be fixed lists in catalog-shared.ts, so a category or a
 * material added from the dashboard had no label on the shop, could
 * not be picked on a product, and did not resolve under /collections.
 * The fixed lists remain only as the fallback for a slug the database
 * does not know (a deleted row still named on an old order).
 *
 * Wrapped in React's cache(): one query per request however many
 * components ask.
 */

export type CategoryRef = { slug: string; name: string; active: boolean; models: number };
export type MaterialRef = { slug: string; name: string; kind: string };

export const getCategories = cache(async (): Promise<CategoryRef[]> => {
  const rows = await db.deviceCategory.findMany({
    orderBy: { position: "asc" },
    select: { slug: true, name: true, active: true, _count: { select: { models: true } } },
  });
  return rows
    .filter((c) => c.slug !== UNCATEGORISED)
    .map((c) => ({ slug: c.slug, name: c.name, active: c.active, models: c._count.models }));
});

export const getMaterials = cache(async (): Promise<MaterialRef[]> => {
  return db.material.findMany({
    orderBy: { position: "asc" },
    select: { slug: true, name: true, kind: true },
  });
});

/** slug -> display name, database first. */
export const getCategoryLabels = cache(async (): Promise<Record<string, string>> => {
  const rows = await getCategories();
  return { ...CATEGORY_LABEL, ...Object.fromEntries(rows.map((c) => [c.slug, c.name])) };
});

export const getMaterialLabels = cache(async (): Promise<Record<string, string>> => {
  const rows = await getMaterials();
  return { ...FINISH_LABEL, ...Object.fromEntries(rows.map((m) => [m.slug, m.name])) };
});

/**
 * Slugs a design collection may not take: every category and material
 * (they share /collections/<slug>) plus the routes under it.
 */
export async function reservedCollectionSlugs(): Promise<Set<string>> {
  const [cats, mats] = await Promise.all([
    db.deviceCategory.findMany({ select: { slug: true } }),
    db.material.findMany({ select: { slug: true } }),
  ]);
  return new Set([
    ...Object.keys(CATEGORY_LABEL),
    ...Object.keys(FINISH_LABEL),
    ...cats.map((c) => c.slug),
    ...mats.map((m) => m.slug),
    "all",
    "products",
    "new",
    UNCATEGORISED,
  ]);
}
