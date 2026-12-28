import { redirect } from "next/navigation";

/** Categories live in My Shop now. */
export default function OldDevicesPage() {
  redirect("/admin/shop");
}
