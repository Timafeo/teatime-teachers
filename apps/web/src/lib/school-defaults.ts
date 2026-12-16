import { getDb, memberTags, memberships, schoolTags, users } from "@teatime/db";
import { and, eq, sql } from "drizzle-orm";

export const teacherTagName = "Teacher";

export async function ensureSchoolToolDefaults(organizationId: string) {
  const database = getDb();
  const [existing] = await database
    .select({ id: schoolTags.id, name: schoolTags.name })
    .from(schoolTags)
    .where(and(eq(schoolTags.organizationId, organizationId), sql`lower(${schoolTags.name}) = ${teacherTagName.toLowerCase()}`))
    .limit(1);
  let tagId = existing?.id ?? "";
  if (existing && existing.name !== teacherTagName) {
    await database.update(schoolTags).set({ name: teacherTagName }).where(eq(schoolTags.id, existing.id));
  }
  if (!tagId) {
    const [created] = await database
      .insert(schoolTags)
      .values({ organizationId, name: teacherTagName })
      .returning({ id: schoolTags.id });
    tagId = created?.id ?? "";
  }
  if (!tagId) return;

  const teachers = await database
    .select({ userId: memberships.userId })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.organizationId, organizationId), eq(users.privilege, "teacher")));
  if (teachers.length > 0) {
    await database
      .insert(memberTags)
      .values(teachers.map((teacher) => ({ tagId, userId: teacher.userId, organizationId })))
      .onConflictDoNothing();
  }
}
