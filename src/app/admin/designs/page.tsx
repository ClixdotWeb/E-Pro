import { PageHeader } from "@/components/admin/ui";
import { DesignManager } from "@/components/admin/DesignManager";
import { getAllDesigns, getDesignCategories } from "@/lib/designs";
import { getCategoryChoices } from "@/lib/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Designs" };

/**
 * Designs.
 *
 * The artwork a customer picks in step one of the model page. Until
 * something is here that step is greyed out and an order says which
 * coverage was bought but not which picture to print.
 */
export default async function DesignsPage() {
  const [categories, designs, shopCategories] = await Promise.all([
    getDesignCategories(),
    getAllDesigns(),
    getCategoryChoices(),
  ]);

  return (
    <>
      <PageHeader
        title="Designs"
        description="The artwork customers choose from, grouped by skin type. Each design is sold on the devices its skin type is ticked for."
      />
      <DesignManager
        categories={categories}
        designs={designs}
        shopCategories={shopCategories}
      />
    </>
  );
}
