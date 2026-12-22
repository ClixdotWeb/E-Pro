import { createHash } from "node:crypto";

/** Shared by the dashboard actions, the importer and the tests. */

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .trim()
    // "+" is a different phone (Realme 9 Pro vs 9 Pro+), so it is
    // spelled out, as the sheet importer always has.
    .replace(/\+/g, " plus ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Rupees typed by a human -> integer paise. Never a float near money. */
export function toPaise(rupees: string | number): number {
  const n = Number(rupees);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

/** The one slug format for a device model: category-brand-name. */
export function modelSlug(category: string, brand: string, name: string): string {
  return slugify(`${category}-${brand}-${name}`);
}

export function skuFor(finish: string, slug: string, portion = ""): string {
  const full = `EPRO-${finish}-${slug}${portion ? `-${portion}` : ""}`.toUpperCase();
  if (full.length <= 64) return full;
  // Two long names sharing a prefix must not collide, so the tail is
  // a hash of the whole string rather than a counter.
  const hash = createHash("sha1").update(full).digest("hex").slice(0, 7);
  return `${full.slice(0, 56)}-${hash.toUpperCase()}`;
}

/** Laptop parts, in the order a customer reads them. */
export const PORTIONS = ["TOP", "INSIDE", "BOTTOM"] as const;
export type Portion = (typeof PORTIONS)[number];

export const PORTION_LABEL: Record<string, string> = {
  TOP: "Top (lid)",
  INSIDE: "Inside (keyboard deck)",
  BOTTOM: "Bottom",
};

