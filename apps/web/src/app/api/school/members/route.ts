import { getDb, memberTags, memberships } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getAccountAccess, userByEmail } from "../../../../lib/account-access";
import { writeAudit } from "../../../../lib/audit";
import { ensureSchoolToolDefaults } from "../../../../lib/school-defaults";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "school_manager" || !access.schoolId) redirect("/dashboard");
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  if (intent === "remove") {
    const memberId = String(form.get("userId") ?? "");
    if (memberId === user.id) redirect("/school");
    const database = getDb();
    await database
      .delete(memberTags)
      .where(and(eq(memberTags.organizationId, access.schoolId), eq(memberTags.userId, memberId)));
    await database
      .delete(memberships)
      .where(and(eq(memberships.organizationId, access.schoolId), eq(memberships.userId, memberId)));
    const email = String(form.get("email") ?? "").trim();
    await writeAudit({
      actorUserId: user.id,
      action: "membership_change",
      targetLabel: email || memberId,
      beforeValue: access.schoolName ?? "School",
      afterValue: "Removed",
    });
    redirect("/school?member=removed");
  }
  const email = String(form.get("email") ?? "").trim();
  const found = await userByEmail(email);
  if (!found) redirect("/school");
  const existing = await getAccountAccess(found.id);
  if (existing?.schoolId) redirect("/school");
  await getDb().insert(memberships).values({ organizationId: access.schoolId, userId: found.id, role: "teacher" });
  await ensureSchoolToolDefaults(access.schoolId);
  await writeAudit({
    actorUserId: user.id,
    action: "membership_change",
    targetLabel: found.email,
    beforeValue: "No school",
    afterValue: access.schoolName ?? "School",
  });
  redirect("/school");
}
