import { redirect } from "next/navigation";
import { canManageSchool, getAccountAccess } from "../../../../../lib/account-access";
import { isServiceProvider } from "../../../../../lib/providers";
import { refreshSchoolModels } from "../../../../../lib/school-catalog";
import { getCurrentUser } from "../../../../../lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || !canManageSchool(access)) redirect("/dashboard");
  const form = await request.formData();
  const provider = String(form.get("provider") ?? "");
  if (!isServiceProvider(provider)) redirect("/school");
  const ids = await refreshSchoolModels(access.schoolId, provider);
  redirect(ids ? "/school?key=checked" : "/school?key=check-failed");
}
