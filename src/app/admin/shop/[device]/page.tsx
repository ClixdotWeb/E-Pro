import Link from "next/link";
import { notFound } from "next/navigation";
import { ModelManager } from "@/components/admin/ModelManager";
import { PriceGroups } from "@/components/admin/PriceGroups";
import { Crumbs } from "@/components/admin/shop/ShopUi";
import { DeviceHeader, ShopCollections } from "@/components/admin/shop/ShopDevice";
import { getShopDevice } from "@/lib/admin/shop";
import { getModelsForAdmin, getPriceGroups } from "@/lib/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Shop" };

const TABS = [
  { id: "collections", label: "Collections & designs" },
  { id: "models", label: "Brands & models" },
  { id: "prices", label: "Prices" },
] as const;

export default async function ShopDevicePage({
  params,
  searchParams,
}: {
  params: Promise<{ device: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { device: slug } = await params;
  const sp = await searchParams;
  const device = await getShopDevice(slug);
  if (!device) notFound();
  const tab = TABS.find((t) => t.id === sp.tab)?.id ?? "collections";

  return (
    <>
      <Crumbs items={[{ label: "My Shop", href: "/admin/shop" }, { label: device.name }]} />
      <DeviceHeader device={device} />

      <nav aria-label="Sections" className="mb-8 flex flex-wrap gap-2 border-b border-hairline pb-4">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/admin/shop/${slug}?tab=${t.id}`}
            aria-current={t.id === tab ? "page" : undefined}
            className={`inline-flex h-11 items-center rounded-full px-5 text-[15px] font-bold transition-colors ${
              t.id === tab
                ? "bg-accent text-black"
                : "border border-hairline text-text-mid hover:border-hairline-strong hover:text-text-hi"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "collections" && <ShopCollections device={device} />}
      {tab === "models" && (
        <ModelManager key={slug} category={slug} categoryName={device.name} rows={await getModelsForAdmin(slug)} />
      )}
      {tab === "prices" && <Prices slug={slug} name={device.name} />}
    </>
  );
}

async function Prices({ slug, name }: { slug: string; name: string }) {
  const groups = (await getPriceGroups()).filter((c) => c.slug === slug);
  if (!groups.length || groups[0].groups.length === 0)
    return (
      <p className="rounded-[14px] border border-hairline bg-surface-1 p-6 text-[15px] text-text-mid">
        No {name.toLowerCase()} models with prices yet. Add a model under{" "}
        <Link href={`/admin/shop/${slug}?tab=models`} className="font-bold text-accent hover:underline">
          Brands &amp; models
        </Link>{" "}
        first.
      </p>
    );
  return <PriceGroups categories={groups} />;
}
