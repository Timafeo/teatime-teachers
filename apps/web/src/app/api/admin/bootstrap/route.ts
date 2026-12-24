import { redirect } from "next/navigation";
import { claimFirstAdmin, getAccountAccess, privilegeLabel } from "../../../../lib/account-access";
import { writeAudit } from "../../../../lib/audit";
import { getCurrentUser } from "../../../../lib/session";

export async function POST() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const access = await getAccountAccess(user.id);
  if (!access) redirect("/dashboard");
  if (access.privilege === "teatime_admin") redirect("/admin");
  const claimed = await claimFirstAdmin(user.id);
  if (!claimed) redirect("/dashboard");
  await writeAudit({
    actorUserId: user.id,
    action: "privilege_change",
    targetLabel: user.email,
    beforeValue: privilegeLabel(access.privilege),
    afterValue: "Teatime admin",
  });
  redirect("/admin");
}
