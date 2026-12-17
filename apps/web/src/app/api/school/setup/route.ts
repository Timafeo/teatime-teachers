import { organizations, subscriptions, users, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { getAccountAccess } from "../../../../lib/account-access";
import { isUniqueViolation } from "../../../../lib/auth-request";
import { normalizeSchoolDomain, saveSchoolDomain } from "../../../../lib/school-domain";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "school_manager" || !access.schoolId) {
    return Response.json({ error: "Sign in with the school account." }, { status: 401 });
  }
  if (access.setupComplete) return Response.json({ next: "/school" });

  const body = (await request.json().catch(() => null)) as { schoolName?: unknown; adminName?: unknown; domain?: unknown } | null;
  const schoolName = String(body?.schoolName ?? "").replace(/\s+/g, " ").trim();
  const adminName = String(body?.adminName ?? "").replace(/\s+/g, " ").trim();
  const domain = normalizeSchoolDomain(body?.domain);
  if (schoolName.length < 2 || schoolName.length > 80) {
    return Response.json({ error: "Enter the school name." }, { status: 400 });
  }
  if (adminName.length < 1 || adminName.length > 80) {
    return Response.json({ error: "Enter your name." }, { status: 400 });
  }
  if (!domain) {
    return Response.json({ error: "Use the school's own domain, such as school.edu. Public email domains are not accepted." }, { status: 400 });
  }

  try {
    await saveSchoolDomain(access.schoolId, domain);
    await getDb().transaction(async (tx) => {
      await tx.update(users).set({ displayName: adminName }).where(eq(users.id, user.id));
      await tx
        .update(organizations)
        .set({ name: schoolName, setupComplete: true })
        .where(eq(organizations.id, access.schoolId));
      await tx
        .update(subscriptions)
        .set({ status: "active", monthlyAmountCents: 4000 })
        .where(and(eq(subscriptions.organizationId, access.schoolId), eq(subscriptions.kind, "school_plan")));
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return Response.json({ error: "Another school already uses that domain." }, { status: 409 });
    }
    throw error;
  }

  return Response.json({ next: "/school" });
}
