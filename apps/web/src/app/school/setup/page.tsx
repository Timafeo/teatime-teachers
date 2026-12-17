import { redirect } from "next/navigation";
import { getAccountAccess } from "../../../lib/account-access";
import { emailDomainOf } from "../../../lib/school-domain";
import { getCurrentUser } from "../../../lib/session";
import { SchoolSetupForm } from "./setup-form";

export default async function SchoolSetupPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const access = await getAccountAccess(user.id);
  if (access?.privilege !== "school_manager" || !access.schoolId) redirect("/dashboard");
  if (access.setupComplete) redirect("/school");

  return (
    <main>
      <p className="eyebrow">School setup</p>
      <SchoolSetupForm suggestedDomain={emailDomainOf(user.email) ?? ""} />
    </main>
  );
}
