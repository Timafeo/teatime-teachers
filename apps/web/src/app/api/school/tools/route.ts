import { getDb, schoolTags, toolAccess, toolTagGrants } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getAccountAccess } from "../../../../lib/account-access";
import { writeAudit } from "../../../../lib/audit";
import { getCurrentUser } from "../../../../lib/session";
import { managedTools } from "../../../../lib/tools";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "school_manager" || !access.schoolId) redirect("/dashboard");
  const form = await request.formData();
  const toolId = String(form.get("toolId") ?? "");
  const tool = managedTools.find((item) => item.id === toolId);
  if (!tool) redirect("/school");
  const requested = new Set(form.getAll("tagId").map((value) => String(value)));
  const database = getDb();
  const owned = await database
    .select({ id: schoolTags.id, name: schoolTags.name })
    .from(schoolTags)
    .where(eq(schoolTags.organizationId, access.schoolId))
    .orderBy(schoolTags.name);
  const chosen = owned.filter((tag) => requested.has(tag.id));
  const blocked = String(form.get("access") ?? "allow") === "block";
  await database
    .insert(toolAccess)
    .values({ organizationId: access.schoolId, toolId: tool.id, blocked })
    .onConflictDoUpdate({
      target: [toolAccess.organizationId, toolAccess.toolId],
      set: { blocked },
    });
  await database.delete(toolTagGrants).where(and(eq(toolTagGrants.organizationId, access.schoolId), eq(toolTagGrants.toolId, tool.id)));
  if (chosen.length > 0) {
    await database.insert(toolTagGrants).values(
      chosen.map((tag) => ({ organizationId: access.schoolId, toolId: tool.id, tagId: tag.id })),
    );
  }
  const limit = chosen.map((tag) => tag.name).join(", ");
  await writeAudit({
    actorUserId: user.id,
    action: "tool_assignment",
    targetLabel: tool.name,
    afterValue: blocked ? "Blocked" : limit ? `Allowed: ${limit}`.slice(0, 80) : "Allowed for every teacher",
  });
  redirect("/school");
}
