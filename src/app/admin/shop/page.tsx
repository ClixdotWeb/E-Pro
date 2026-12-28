import { ShopCategories } from "@/components/admin/shop/ShopCategories";
import { getShopCategories } from "@/lib/admin/shop";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Shop" };

/**
 * My Shop: the dashboard laid out the way the shop is. Category, then
 * its collections, then the designs - each a folder of photos with a
 * big "+ Add" in it.
 */
export default async function ShopPage() {
  const categories = await getShopCategories();
  return (
    <>
      <header className="mb-8">
        <h1 className="text-[30px] font-bold tracking-tight text-text-hi">My Shop</h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-text-mid">
          Your shop, the way customers see it. Open a category to add collections, designs, models and prices.
        </p>
      </header>
      <ShopCategories categories={categories} />
    </>
  );
}
