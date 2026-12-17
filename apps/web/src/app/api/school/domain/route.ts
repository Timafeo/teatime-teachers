import { redirect } from "next/navigation";
import { getAccountAccess } from "../../../../lib/account-access";
import { isUniqueViolation } from "../../../../lib/auth-request";
import { normalizeSchoolDomain, saveSchoolDomain } from "../../../../lib/school-domain";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "school_manager" || !access.schoolId) redirect("/dashboard");
  const form = await request.formData();
  const back = String(form.get("return") ?? "") === "settings" ? "/settings?section=school" : "/school";
  const domain = normalizeSchoolDomain(form.get("domain"));
  const join = back.includes("?") ? "&" : "?";
  if (!domain) redirect(`${back}${join}domain=invalid`);
  let joined = 0;
  try {
    joined = await saveSchoolDomain(access.schoolId, domain);
  } catch (error) {
    if (isUniqueViolation(error)) redirect(`${back}${join}domain=taken`);
    throw error;
  }
  redirect(`${back}${join}domain=saved&joined=${joined}`);
}
