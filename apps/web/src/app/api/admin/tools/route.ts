import { getDb, organizationalTools, organizations, toolAssignments } from "@teatime/db";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getAccountAccess } from "../../../../lib/account-access";
import { writeAudit } from "../../../../lib/audit";
import { isLocalDeployment } from "../../../../lib/deployment";
import { getCurrentUser } from "../../../../lib/session";

function clip(value: FormDataEntryValue | null, max: number) {
  const clean = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return clean.length <= max ? clean : null;
}

export async function POST(request: Request) {
  if (isLocalDeployment()) redirect("/admin");
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "teatime_admin") redirect("/dashboard");
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  if (intent === "create") {
    const name = clip(form.get("name"), 80);
    const schoolId = String(form.get("schoolId") ?? "");
    if (!name || name.length < 2) redirect("/admin/tools");
    const [school] = await getDb().select({ name: organizations.name }).from(organizations).where(eq(organizations.id, schoolId)).limit(1);
    if (!school) redirect("/admin/tools");
    await getDb().insert(organizationalTools).values({ organizationId: schoolId, name });
    await writeAudit({
      actorUserId: user.id,
      action: "tool_assignment",
      targetLabel: name,
      afterValue: school.name,
    });
    redirect("/admin/tools");
  }
  const toolId = String(form.get("toolId") ?? "");
  const [tool] = await getDb()
    .select({ id: organizationalTools.id, name: organizationalTools.name, organizationId: organizationalTools.organizationId })
    .from(organizationalTools)
    .where(eq(organizationalTools.id, toolId))
    .limit(1);
  if (!tool) redirect("/admin/tools");
  const subject = clip(form.get("subject"), 80);
  const grade = clip(form.get("grade"), 40);
  if (String(form.get("subject") ?? "").trim() && !subject) redirect("/admin/tools");
  if (String(form.get("grade") ?? "").trim() && !grade) redirect("/admin/tools");
  await getDb().insert(toolAssignments).values({
    toolId: tool.id,
    organizationId: tool.organizationId,
    subject,
    grade,
  });
  const setLabel = [subject, grade].filter(Boolean).join(", ") || "Whole school";
  await writeAudit({
    actorUserId: user.id,
    action: "tool_assignment",
    targetLabel: tool.name,
    afterValue: setLabel,
  });
  redirect("/admin/tools");
}
