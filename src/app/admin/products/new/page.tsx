import { PageHeader } from "@/components/admin/ui";
import { EMPTY_DRAFT, ProductForm } from "@/components/admin/ProductForm";
import { getCategories, getMaterials } from "@/lib/taxonomy";

export const dynamic = "force-dynamic";

export const metadata = { title: "Add product" };

export default async function NewProductPage() {
  const [categories, materials] = await Promise.all([getCategories(), getMaterials()]);
  return (
    <>
      <PageHeader
        title="Add product"
        description="A name and one model with a price is enough to start."
        back={{ label: "Products", href: "/admin/products" }}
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
