import { redirect } from "next/navigation";
import { canManageSchool, getAccountAccess } from "../../../lib/account-access";
import { emailDomainOf } from "../../../lib/school-domain";
import { getCurrentUser } from "../../../lib/session";
import { SchoolSetupForm } from "./setup-form";

export default async function SchoolSetupPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const access = await getAccountAccess(user.id);
  if (!canManageSchool(access)) redirect("/dashboard");
  if (access.setupComplete) redirect("/school");

  return (
    <main>
      <p className="eyebrow">School setup</p>
      <SchoolSetupForm suggestedDomain={emailDomainOf(user.email) ?? ""} />
    </main>
  );
}
