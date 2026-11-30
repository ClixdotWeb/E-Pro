import { PageHeader } from "@/components/admin/ui";
import { PriceGroups } from "@/components/admin/PriceGroups";
import { getPriceGroups } from "@/lib/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pricing" };

export default async function PricingPage() {
  const categories = await getPriceGroups();

  return (
    <>
      <PageHeader
        title="Pricing"
        description="Models that cost the same are grouped. Change a group's price and every model in it follows."
      />
      <PriceGroups categories={categories} />
    </>
  );
}
