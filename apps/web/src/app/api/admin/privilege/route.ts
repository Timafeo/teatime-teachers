import { getDb, identities, memberships, organizations, subscriptions, users } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { asPrivilege, getAccountAccess, privilegeLabel } from "../../../../lib/account-access";
import { writeAudit } from "../../../../lib/audit";
import { isLocalDeployment } from "../../../../lib/deployment";
import { ensureSchoolToolDefaults } from "../../../../lib/school-defaults";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  if (isLocalDeployment()) redirect("/admin");
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "teatime_admin") redirect("/dashboard");
  const form = await request.formData();
  const accountId = String(form.get("accountId") ?? "");
  const privilege = asPrivilege(String(form.get("privilege") ?? ""));
  const schoolName = String(form.get("schoolName") ?? "").replace(/\s+/g, " ").trim();
  const target = await getAccountAccess(accountId);
  if (!target) redirect("/admin");
  const [identity] = await getDb()
    .select({ email: identities.providerAccountId })
    .from(identities)
    .where(and(eq(identities.userId, accountId), eq(identities.provider, "email")))
    .limit(1);
  const label = identity?.email || accountId;
  if (accountId === user.id && privilege !== "teatime_admin") redirect("/admin");
  if (privilege === "school_manager" && !target.schoolId) {
    if (schoolName.length < 2 || schoolName.length > 80) redirect("/admin");
    const [school] = await getDb().insert(organizations).values({ name: schoolName }).returning({ id: organizations.id });
    await getDb().insert(memberships).values({ organizationId: school.id, userId: accountId, role: "admin" });
    await getDb().insert(subscriptions).values({ organizationId: school.id, kind: "school_plan", status: "paused" });
    await ensureSchoolToolDefaults(school.id);
    await writeAudit({
      actorUserId: user.id,
      action: "membership_change",
      targetLabel: schoolName,
      beforeValue: "No school",
      afterValue: schoolName,
    });
  }
  await getDb().update(users).set({ privilege }).where(eq(users.id, accountId));
  await writeAudit({
    actorUserId: user.id,
    action: "privilege_change",
    targetLabel: label,
    beforeValue: privilegeLabel(target.privilege),
    afterValue: privilegeLabel(privilege),
  });
  redirect("/admin");
}
