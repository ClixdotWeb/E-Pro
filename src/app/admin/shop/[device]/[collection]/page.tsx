import { notFound } from "next/navigation";
import { ShopDesigns } from "@/components/admin/shop/ShopDesigns";
import { Crumbs } from "@/components/admin/shop/ShopUi";
import { getShopCollection } from "@/lib/admin/shop";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Shop" };

export default async function ShopCollectionPage({
  params,
}: {
  params: Promise<{ device: string; collection: string }>;
}) {
  const { device, collection } = await params;
  const page = await getShopCollection(device, collection);
  if (!page) notFound();

  return (
    <>
      <Crumbs
        items={[
          { label: "My Shop", href: "/admin/shop" },
          { label: page.device.name, href: `/admin/shop/${device}` },
          { label: page.collection.name },
        ]}
      />
      <header className="mb-8">
        <h1 className="text-[30px] font-bold tracking-tight text-text-hi">
          {page.collection.name} <span className="text-text-low">for {page.device.name}</span>
        </h1>
        <p className="mt-2 text-[15px] text-text-mid">
          {page.designs.length === 0
            ? "No designs yet. Press + Add design to put the first one on the shop."
            : "Tap a design to change its photo or name. Hide takes it off the shop without deleting it."}
        </p>
      </header>
      <ShopDesigns page={page} />
    </>
  );
}
