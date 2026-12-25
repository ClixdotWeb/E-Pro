import { PageHeader } from "@/components/admin/ui";
import { EMPTY_DRAFT, ProductForm } from "@/components/admin/ProductForm";
import { getCategories, getMaterials } from "@/lib/taxonomy";

export const dynamic = "force-dynamic";

export const metadata = { title: "Add a material" };

export default async function NewProductPage() {
  const [categories, materials] = await Promise.all([getCategories(), getMaterials()]);
  return (
    <>
      <PageHeader
        title="Add a material"
        description="A new material for one device, e.g. Laptop Skins - Carbon Fibre. To add a design, go to Designs instead."
        back={{ label: "Materials", href: "/admin/products" }}
      />

      <ProductForm
        initial={EMPTY_DRAFT}
        mode="new"
        categories={categories}
        materials={materials}
      />
    </>
  );
}
