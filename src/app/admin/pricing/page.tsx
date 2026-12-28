import { redirect } from "next/navigation";

/** Prices are a tab inside each category in My Shop now. */
export default function OldPricesPage() {
  redirect("/admin/shop");
}
