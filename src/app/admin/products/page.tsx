import { getCategoryLabels } from "@/lib/taxonomy";
import { PageHeader } from "@/components/admin/ui";
import { ProductTable } from "@/components/admin/ProductTable";
import { getAllProducts } from "@/lib/catalog";

export const metadata = { title: "Materials" };

type Filter = "all" | "no-photo" | "odd-price" | "no-category";

const VALID: Filter[] = ["all", "no-photo", "odd-price", "no-category"];

export default async function AdminProductsPage({
  searchParams,
}: PageProps<"/admin/products">) {
  const sp = await searchParams;
  const raw = typeof sp.filter === "string" ? sp.filter : "all";
  const filter = (VALID as string[]).includes(raw) ? (raw as Filter) : "all";
  const products = await getAllProducts();

  return (
    <>
      <PageHeader
        title="Materials"
        description="Each device in each material (Printed, Korean, Imported...) with its price per model. Click a row to change prices or add a model to it. Designs are added under Designs, not here."
        action={{ label: "Add a material", href: "/admin/products/new" }}
      />

      <ProductTable
        products={products}
        initialFilter={filter}
        categoryLabels={await getCategoryLabels()}
      />
    </>
  );
}
