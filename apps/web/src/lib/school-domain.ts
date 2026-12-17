import { getDb, identities, memberships, organizations } from "@teatime/db";
import { and, eq, sql } from "drizzle-orm";
import { isUniqueViolation } from "./auth-request";

const PUBLIC_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "yahoo.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
]);

export function emailDomainOf(email: string) {
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  return email.slice(at + 1);
}

export function normalizeSchoolDomain(value: unknown) {
  let domain = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "");
  if (domain.length < 3 || domain.length > 253) return null;
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain)) {
    return null;
  }
  if (PUBLIC_EMAIL_DOMAINS.has(domain)) return null;
  return domain;
}

export async function joinTeachersForDomain(organizationId: string, domain: string) {
  const database = getDb();
  const matches = await database
    .select({ userId: identities.userId })
    .from(identities)
    .where(and(eq(identities.provider, "email"), sql`${identities.providerAccountId} like ${`%@${domain}`}`));
  let joined = 0;
  for (const match of matches) {
    try {
      await database.insert(memberships).values({
        organizationId,
        userId: match.userId,
        role: "teacher",
      });
      joined += 1;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
  return joined;
}

export async function saveSchoolDomain(organizationId: string, domain: string) {
  await getDb().update(organizations).set({ emailDomain: domain }).where(eq(organizations.id, organizationId));
  return joinTeachersForDomain(organizationId, domain);
}

export async function joinNewTeacherByEmail(userId: string, email: string) {
  const domain = emailDomainOf(email);
  if (!domain) return;
  const [school] = await getDb()
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.emailDomain, domain))
    .limit(1);
  if (!school) return;
  try {
    await getDb().insert(memberships).values({
      organizationId: school.id,
      userId,
      role: "teacher",
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }
}
