import { redirect } from "next/navigation";
import { getAccountAccess } from "../../../../../lib/account-access";
import { isServiceProvider } from "../../../../../lib/providers";
import { refreshSchoolModels } from "../../../../../lib/school-catalog";
import { getCurrentUser } from "../../../../../lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "school_manager" || !access.schoolId) redirect("/dashboard");
  const form = await request.formData();
  const provider = String(form.get("provider") ?? "");
  if (provider === "ollama" || !isServiceProvider(provider)) redirect("/school");
  const ids = await refreshSchoolModels(access.schoolId, provider);
  redirect(ids ? "/school?key=checked" : "/school?key=check-failed");
}
