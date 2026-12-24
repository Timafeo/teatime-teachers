import {
  connections,
  getDb,
  identities,
  memberships,
  memberTags,
  organizationalTools,
  organizations,
  schoolTags,
  subscriptions,
  toolAccess,
  toolAssignments,
  toolTagGrants,
  users,
} from "@teatime/db";
import { and, desc, eq, sql } from "drizzle-orm";
import { isServiceProvider, keyOptionLabel, parseKeyOption, type KeyOption } from "./providers";
import { classroomTools, myToolsId } from "./tools";

export type Privilege = "teacher" | "school_manager" | "teatime_admin";

export function privilegeLabel(value: string) {
  if (value === "school_manager") return "School manager";
  if (value === "teatime_admin") return "Teatime admin";
  return "Teacher";
}

export function asPrivilege(value: string): Privilege {
  if (value === "school_manager" || value === "teatime_admin") return value;
  return "teacher";
}

type SchoolAccessFields = {
  privilege: Privilege;
  schoolId: string | null;
  schoolRole: string | null;
  setupComplete: boolean;
};

export function canManageSchool<T extends SchoolAccessFields>(
  access: T | null | undefined,
): access is T & { schoolId: string } {
  if (!access?.schoolId) return false;
  if (access.privilege === "school_manager") return true;
  return access.privilege === "teatime_admin" && (access.schoolRole === "admin" || access.schoolRole === "owner");
}

export function schoolSetupPending(access: SchoolAccessFields | null | undefined) {
  return canManageSchool(access) && access.setupComplete === false;
}

export async function hasTeatimeAdmin() {
  const [row] = await getDb().select({ id: users.id }).from(users).where(eq(users.privilege, "teatime_admin")).limit(1);
  return Boolean(row);
}

export async function claimFirstAdmin(userId: string) {
  const updated = await getDb()
    .update(users)
    .set({ privilege: "teatime_admin" })
    .where(and(eq(users.id, userId), sql`not exists (select 1 from users where privilege = 'teatime_admin')`))
    .returning({ id: users.id });
  return updated.length > 0;
}

function sameText(left: string | null, right: string | null) {
  return (left ?? "").trim().toLowerCase() === (right ?? "").trim().toLowerCase();
}

export async function getAccountAccess(userId: string) {
  const database = getDb();
  const [user] = await database.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return null;
  const [membership] = await database
    .select({
      organizationId: memberships.organizationId,
      schoolName: organizations.name,
      schoolRole: memberships.role,
      subject: memberships.subject,
      grade: memberships.grade,
      failStreak: organizations.orgKeyFailStreak,
      emailDomain: organizations.emailDomain,
      setupComplete: organizations.setupComplete,
    })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .where(eq(memberships.userId, userId))
    .limit(1);

  return {
    privilege: asPrivilege(user.privilege),
    storedKey: user.keyChoice,
    schoolId: membership?.organizationId ?? null,
    schoolName: membership?.schoolName ?? null,
    emailDomain: membership?.emailDomain ?? null,
    setupComplete: membership?.setupComplete ?? true,
    schoolRole: membership?.schoolRole ?? null,
    subject: membership?.subject ?? null,
    grade: membership?.grade ?? null,
    failStreak: membership?.failStreak ?? 0,
  };
}

async function schoolAccessActive(organizationId: string) {
  const [access] = await getDb()
    .select({ status: subscriptions.status })
    .from(subscriptions)
    .where(and(eq(subscriptions.organizationId, organizationId), eq(subscriptions.kind, "school_plan")))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);
  return access?.status === "active";
}

export async function keyChoices(userId: string) {
  const access = await getAccountAccess(userId);
  const options: KeyOption[] = [];
  if (!access) return { options, selectedId: "" };
  const personal = await getDb()
    .select({ provider: connections.provider })
    .from(connections)
    .where(and(eq(connections.ownerType, "user"), eq(connections.ownerId, userId), eq(connections.custody, "personal")))
    .orderBy(desc(connections.createdAt));
  const seen = new Set<string>();
  for (const row of personal) {
    if (!isServiceProvider(row.provider) || seen.has(row.provider)) continue;
    seen.add(row.provider);
    options.push({
      id: `${row.provider}:personal`,
      provider: row.provider,
      source: "personal",
      label: keyOptionLabel(row.provider, "personal", null),
    });
  }
  if (access.schoolId && (await schoolAccessActive(access.schoolId))) {
    const schoolKeys = await getDb()
      .select({ provider: connections.provider })
      .from(connections)
      .where(
        and(
          eq(connections.ownerType, "organization"),
          eq(connections.ownerId, access.schoolId),
          eq(connections.custody, "school"),
        ),
      );
    for (const row of schoolKeys) {
      if (!isServiceProvider(row.provider)) continue;
      options.push({
        id: `${row.provider}:school`,
        provider: row.provider,
        source: "school",
        label: keyOptionLabel(row.provider, "school", access.schoolName),
      });
    }
  }
  const stored = parseKeyOption(access.storedKey);
  const storedId = stored ? `${stored.provider}:${stored.source}` : "";
  const selected = options.find((option) => option.id === storedId) ?? options.find((option) => option.source === "personal") ?? options[0] ?? null;
  return { options, selectedId: selected?.id ?? "" };
}

export async function schoolProviders(organizationId: string) {
  const rows = await getDb()
    .select({ provider: connections.provider })
    .from(connections)
    .where(and(eq(connections.ownerType, "organization"), eq(connections.ownerId, organizationId), eq(connections.custody, "school")));
  return new Set(rows.map((row) => row.provider));
}

export async function listAccounts() {
  const rows = await getDb()
    .select({
      id: users.id,
      displayName: users.displayName,
      privilege: users.privilege,
      email: identities.providerAccountId,
      schoolId: organizations.id,
      schoolName: organizations.name,
    })
    .from(users)
    .innerJoin(identities, and(eq(identities.userId, users.id), eq(identities.provider, "email")))
    .leftJoin(memberships, eq(memberships.userId, users.id))
    .leftJoin(organizations, eq(organizations.id, memberships.organizationId))
    .orderBy(identities.providerAccountId);
  return rows.map((row) => ({ ...row, privilege: asPrivilege(row.privilege) }));
}

export async function listSchools() {
  return getDb()
    .select({
      id: organizations.id,
      name: organizations.name,
      failStreak: organizations.orgKeyFailStreak,
      status: subscriptions.status,
    })
    .from(organizations)
    .leftJoin(subscriptions, and(eq(subscriptions.organizationId, organizations.id), eq(subscriptions.kind, "school_plan")))
    .orderBy(organizations.name);
}

export async function schoolMembers(organizationId: string) {
  const database = getDb();
  const members = await database
    .select({
      userId: users.id,
      email: identities.providerAccountId,
      displayName: users.displayName,
      privilege: users.privilege,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .innerJoin(identities, and(eq(identities.userId, users.id), eq(identities.provider, "email")))
    .where(eq(memberships.organizationId, organizationId))
    .orderBy(identities.providerAccountId);
  const [tags, links] = await Promise.all([
    database
      .select({ id: schoolTags.id, name: schoolTags.name })
      .from(schoolTags)
      .where(eq(schoolTags.organizationId, organizationId))
      .orderBy(schoolTags.name),
    database
      .select({ userId: memberTags.userId, id: schoolTags.id, name: schoolTags.name })
      .from(memberTags)
      .innerJoin(schoolTags, eq(schoolTags.id, memberTags.tagId))
      .where(eq(memberTags.organizationId, organizationId))
      .orderBy(schoolTags.name),
  ]);
  return {
    members: members.map((member) => ({
      ...member,
      privilege: asPrivilege(member.privilege),
      tags: links.filter((link) => link.userId === member.userId).map((link) => ({ id: link.id, name: link.name })),
    })),
    tags,
  };
}

export async function schoolToolGrants(organizationId: string) {
  return getDb()
    .select({ toolId: toolTagGrants.toolId, tagId: toolTagGrants.tagId })
    .from(toolTagGrants)
    .where(eq(toolTagGrants.organizationId, organizationId));
}

export async function schoolBlockedTools(organizationId: string) {
  const rows = await getDb()
    .select({ toolId: toolAccess.toolId })
    .from(toolAccess)
    .where(and(eq(toolAccess.organizationId, organizationId), eq(toolAccess.blocked, true)));
  return new Set(rows.map((row) => row.toolId));
}

async function teacherTagIds(userId: string, organizationId: string) {
  const rows = await getDb()
    .select({ tagId: memberTags.tagId })
    .from(memberTags)
    .where(and(eq(memberTags.organizationId, organizationId), eq(memberTags.userId, userId)));
  return new Set(rows.map((row) => row.tagId));
}

export type ToolReach = "school" | "personal" | "closed";

async function hasPersonalKey(userId: string) {
  const [row] = await getDb()
    .select({ id: connections.id })
    .from(connections)
    .where(and(eq(connections.ownerType, "user"), eq(connections.ownerId, userId), eq(connections.custody, "personal")))
    .limit(1);
  return Boolean(row);
}

export async function teacherAwaitingKeys(userId: string) {
  const access = await getAccountAccess(userId);
  if (!access?.schoolId || access.privilege !== "teacher") return false;
  const [providers, personal] = await Promise.all([schoolProviders(access.schoolId), hasPersonalKey(userId)]);
  return providers.size === 0 && !personal;
}

function schoolAllows(blocked: Set<string>, grants: { toolId: string; tagId: string }[], tags: Set<string>, toolId: string) {
  if (blocked.has(toolId)) return false;
  const required = grants.filter((grant) => grant.toolId === toolId).map((grant) => grant.tagId);
  if (required.length === 0) return true;
  return required.some((tagId) => tags.has(tagId));
}

export async function toolReach(userId: string, toolId: string): Promise<ToolReach> {
  const access = await getAccountAccess(userId);
  if (!access?.schoolId || access.privilege !== "teacher") return "school";
  const [blocked, grants, tags, personal] = await Promise.all([
    schoolBlockedTools(access.schoolId),
    schoolToolGrants(access.schoolId),
    teacherTagIds(userId, access.schoolId),
    hasPersonalKey(userId),
  ]);
  if (schoolAllows(blocked, grants, tags, toolId)) return "school";
  return personal ? "personal" : "closed";
}

export async function customToolsOpen(userId: string) {
  return (await toolReach(userId, myToolsId)) === "school";
}

export async function customToolReach(userId: string) {
  return toolReach(userId, myToolsId);
}

export async function visibleClassroomTools(userId: string) {
  const access = await getAccountAccess(userId);
  if (!access?.schoolId || access.privilege !== "teacher") {
    return classroomTools.map((tool) => ({ ...tool, personalOnly: false }));
  }
  const [blocked, grants, tags, personal] = await Promise.all([
    schoolBlockedTools(access.schoolId),
    schoolToolGrants(access.schoolId),
    teacherTagIds(userId, access.schoolId),
    hasPersonalKey(userId),
  ]);
  return classroomTools.flatMap((tool) => {
    if (schoolAllows(blocked, grants, tags, tool.id)) return [{ ...tool, personalOnly: false }];
    if (personal) return [{ ...tool, personalOnly: true }];
    return [];
  });
}

export async function assignedTools(userId: string) {
  const access = await getAccountAccess(userId);
  if (!access?.schoolId) return [];
  const rows = await getDb()
    .select({
      id: organizationalTools.id,
      name: organizationalTools.name,
      subject: toolAssignments.subject,
      grade: toolAssignments.grade,
    })
    .from(toolAssignments)
    .innerJoin(organizationalTools, eq(organizationalTools.id, toolAssignments.toolId))
    .where(eq(toolAssignments.organizationId, access.schoolId));
  return rows.filter(
    (row) =>
      (row.subject === null || sameText(row.subject, access.subject)) &&
      (row.grade === null || sameText(row.grade, access.grade)),
  );
}

export async function userByEmail(email: string) {
  const [row] = await getDb()
    .select({ id: users.id, email: identities.providerAccountId })
    .from(identities)
    .innerJoin(users, eq(users.id, identities.userId))
    .where(and(eq(identities.provider, "email"), eq(sql`lower(${identities.providerAccountId})`, email.trim().toLowerCase())))
    .limit(1);
  return row ?? null;
}
