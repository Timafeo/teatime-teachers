import { redirect } from "next/navigation";

export default function KeysPage() {
  redirect("/settings?section=keys");
}
