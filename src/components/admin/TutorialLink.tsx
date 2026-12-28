"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Help for the screen you are on.
 *
 * Sits in the dashboard's top bar and opens the tutorial at the topic
 * that teaches this screen, so nobody has to leave what they are
 * doing, find the tutorial and then find the right minute of it.
 *
 * The topics are named here rather than read from the tutorial's data:
 * this is on every screen, and that file carries the whole transcript.
 */
const TOPIC_BY_SCREEN: Record<string, { id: string; label: string }> = {
  orders: { id: "orders", label: "orders" },
  shop: { id: "basics", label: "your shop" },
  customers: { id: "customers", label: "customers" },
  categories: { id: "categories", label: "devices" },
  models: { id: "devices", label: "brands and models" },
  designs: { id: "designs", label: "designs" },
  products: { id: "products", label: "materials" },
  pricing: { id: "pricing", label: "prices" },
  stock: { id: "stock", label: "stock" },
  faq: { id: "faq", label: "FAQ" },
  reviews: { id: "reviews", label: "reviews" },
  discounts: { id: "discounts", label: "discounts" },
  settings: { id: "settings", label: "settings" },
};

export function TutorialLink() {
  const parts = usePathname().split("/");
  const screen = parts[2] ?? "";
  if (screen === "tutorial") return null;

  const topic =
    screen === "designs" && parts[3] === "bulk"
      ? { id: "bulk", label: "bulk upload" }
      : (TOPIC_BY_SCREEN[screen] ?? { id: "overview", label: "overview" });

  return (
    <Link
      href={`/admin/tutorial?topic=${topic.id}`}
      aria-label={`Watch how ${topic.label} works`}
      className="mr-auto inline-flex items-center gap-2 rounded-[var(--r-md)] border border-hairline px-3 py-2 text-[13px] font-medium text-text-mid transition-colors hover:border-hairline-strong hover:text-text-hi"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-accent">
        <circle cx="12" cy="12" r="9" />
        <path d="M10 8.5l5.5 3.5-5.5 3.5z" fill="currentColor" stroke="none" />
      </svg>
      <span className="hidden sm:inline">Watch how this works</span>
      <span className="sm:hidden">Help</span>
    </Link>
  );
}
