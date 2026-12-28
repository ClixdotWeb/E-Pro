import { redirect } from "next/navigation";

/** Designs are added inside a category's collection in My Shop now. */
export default function OldDesignsPage() {
  redirect("/admin/shop");
}
