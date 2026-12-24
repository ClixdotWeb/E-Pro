import { PageHeader } from "@/components/admin/ui";
import { BulkDesignUpload } from "@/components/admin/BulkDesignUpload";
import { getDesignCategories } from "@/lib/designs";
import { getCategories } from "@/lib/taxonomy";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bulk upload designs" };

export default async function BulkDesignsPage() {
  const [collections, categories] = await Promise.all([getDesignCategories(), getCategories()]);
  return (
    <>
      <PageHeader
        title="Bulk upload designs"
        description="Add many designs at once. Check runs first and saves nothing; Import saves only the rows that passed."
        back={{ label: "Designs", href: "/admin/designs" }}
      />
      <BulkDesignUpload
        collections={collections.map((c) => ({ slug: c.slug, name: c.name, deviceSlugs: c.deviceSlugs }))}
        categories={categories.map((c) => ({ slug: c.slug, name: c.name, models: c.models }))}
      />
    </>
  );
}
