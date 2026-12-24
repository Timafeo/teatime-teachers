import { getDb, subscriptions } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getAccountAccess } from "../../../../lib/account-access";
import { writeAudit } from "../../../../lib/audit";
import { isLocalDeployment } from "../../../../lib/deployment";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  if (isLocalDeployment()) redirect("/admin");
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "teatime_admin") redirect("/dashboard");
  const form = await request.formData();
  const schoolId = String(form.get("schoolId") ?? "");
  const status = form.get("status") === "active" ? "active" : "paused";
  const schoolName = String(form.get("schoolName") ?? "School").slice(0, 80);
  const [existing] = await getDb()
    .select({ id: subscriptions.id, status: subscriptions.status })
    .from(subscriptions)
    .where(and(eq(subscriptions.organizationId, schoolId), eq(subscriptions.kind, "school_plan")))
    .limit(1);
  if (existing) {
    await getDb().update(subscriptions).set({ status }).where(eq(subscriptions.id, existing.id));
  } else {
    await getDb().insert(subscriptions).values({ organizationId: schoolId, kind: "school_plan", status });
  }
  await writeAudit({
    actorUserId: user.id,
    action: "access_change",
    targetLabel: schoolName,
    beforeValue: existing?.status === "active" ? "Active" : "Paused",
    afterValue: status === "active" ? "Active" : "Paused",
  });
  redirect("/admin");
}
