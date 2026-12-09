import { PageHeader } from "@/components/admin/ui";
import { EMPTY_DRAFT, ProductForm } from "@/components/admin/ProductForm";

export const metadata = { title: "Add product" };

export default function NewProductPage() {
  return (
    <>
      <PageHeader
        title="Add product"
        description="A name and one model with a price is enough to start."
        back={{ label: "Products", href: "/admin/products" }}
      />

      <ProductForm initial={EMPTY_DRAFT} mode="new" />
    </>
  );
}
