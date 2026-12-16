import { getDb, memberTags, memberships, schoolTags } from "@teatime/db";
import { and, eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getAccountAccess } from "../../../../lib/account-access";
import { writeAudit } from "../../../../lib/audit";
import { getCurrentUser } from "../../../../lib/session";

function tagName(value: FormDataEntryValue | null) {
  const clean = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!clean || clean.length > 40) return null;
  return clean;
}

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "school_manager" || !access.schoolId) redirect("/dashboard");
  const schoolId = access.schoolId;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const memberId = String(form.get("userId") ?? "");
  const email = String(form.get("email") ?? memberId).slice(0, 160);
  const database = getDb();
  const [member] = await database
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(and(eq(memberships.organizationId, schoolId), eq(memberships.userId, memberId)))
    .limit(1);
  if (!member) redirect("/school");

  if (intent === "remove") {
    const tagId = String(form.get("tagId") ?? "");
    const [tag] = await database
      .select({ name: schoolTags.name })
      .from(schoolTags)
      .where(and(eq(schoolTags.id, tagId), eq(schoolTags.organizationId, schoolId)))
      .limit(1);
    if (!tag) redirect("/school");
    await database
      .delete(memberTags)
      .where(and(eq(memberTags.tagId, tagId), eq(memberTags.userId, memberId), eq(memberTags.organizationId, schoolId)));
    await writeAudit({
      actorUserId: user.id,
      action: "role_assignment",
      targetLabel: email,
      afterValue: `Removed ${tag.name}`,
    });
    redirect("/school");
  }

  let tagId = String(form.get("tagId") ?? "");
  if (intent === "create") {
    const name = tagName(form.get("name"));
    if (!name) redirect("/school?tag=invalid");
    const [existing] = await database
      .select({ id: schoolTags.id })
      .from(schoolTags)
      .where(and(eq(schoolTags.organizationId, schoolId), sql`lower(${schoolTags.name}) = ${name.toLowerCase()}`))
      .limit(1);
    if (existing) {
      tagId = existing.id;
    } else {
      try {
        const [created] = await database.insert(schoolTags).values({ organizationId: schoolId, name }).returning({ id: schoolTags.id });
        tagId = created?.id ?? "";
      } catch (error) {
        if (!isUniqueViolation(error)) redirect("/school?tag=invalid");
        const [again] = await database
          .select({ id: schoolTags.id })
          .from(schoolTags)
          .where(and(eq(schoolTags.organizationId, schoolId), sql`lower(${schoolTags.name}) = ${name.toLowerCase()}`))
          .limit(1);
        tagId = again?.id ?? "";
      }
    }
  }

  const [tag] = await database
    .select({ id: schoolTags.id, name: schoolTags.name })
    .from(schoolTags)
    .where(and(eq(schoolTags.id, tagId), eq(schoolTags.organizationId, schoolId)))
    .limit(1);
  if (!tag) redirect("/school?tag=invalid");
  await database.insert(memberTags).values({ tagId: tag.id, userId: memberId, organizationId: schoolId }).onConflictDoNothing();
  await writeAudit({
    actorUserId: user.id,
    action: "role_assignment",
    targetLabel: email,
    afterValue: `Added ${tag.name}`,
  });
  redirect("/school");
}
