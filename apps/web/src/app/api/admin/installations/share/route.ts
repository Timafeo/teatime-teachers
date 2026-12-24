import { redirect } from "next/navigation";
import { getAccountAccess } from "../../../../../lib/account-access";
import { isCentralDeployment } from "../../../../../lib/deployment";
import { assignPublicName, withdrawPublicName } from "../../../../../lib/installations";
import { getCurrentUser } from "../../../../../lib/session";

export async function POST(request: Request) {
  if (!isCentralDeployment()) redirect("/dashboard");
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "teatime_admin") redirect("/dashboard");
  const form = await request.formData();
  const installationId = String(form.get("installationId") ?? "");
  const action = String(form.get("action") ?? "assign");
  if (!installationId) redirect("/admin/installations?share=missing");
  if (action === "withdraw") {
    await withdrawPublicName(installationId);
    redirect("/admin/installations?share=withdrawn");
  }
  const result = await assignPublicName(installationId, form.get("publicName"));
  if (!result.ok) redirect(`/admin/installations?share=${result.error}`);
  redirect("/admin/installations?share=saved");
}
