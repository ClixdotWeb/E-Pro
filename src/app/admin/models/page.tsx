import { redirect } from "next/navigation";

/** Brands & models are a tab inside each category in My Shop now. */
export default async function OldModelsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { category } = await searchParams;
  redirect(typeof category === "string" ? `/admin/shop/${category}?tab=models` : "/admin/shop");
}
