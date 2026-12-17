import { identities, memberships, organizations, subscriptions, users, getDb } from "@teatime/db";
import { joinNewTeacherByEmail } from "../../../../lib/school-domain";
import { ensureSchoolToolDefaults } from "../../../../lib/school-defaults";
import { hashPassword } from "../../../../lib/passwords";
import { startSession } from "../../../../lib/session";
import {
  cleanEmail,
  isUniqueViolation,
  readJsonObject,
  rejectsRawSecret,
  validEmail,
  validSalt,
  validVerifier,
} from "../../../../lib/auth-request";

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body || rejectsRawSecret(body)) {
    return Response.json({ error: "The password has to stay in this browser." }, { status: 400 });
  }

  const displayName = String(body.displayName ?? "").trim();
  const email = cleanEmail(body.email);
  const kind = body.kind === "school" ? "school" : "teacher";
  if (kind === "teacher" && (displayName.length < 1 || displayName.length > 80)) {
    return Response.json({ error: "Enter the name you want teachers and schools to see." }, { status: 400 });
  }
  if (!validEmail(email)) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  if (!validSalt(body.loginSalt) || !validSalt(body.vaultSalt) || !validVerifier(body.verifier)) {
    return Response.json({ error: "The account could not be saved. Try again." }, { status: 400 });
  }

  try {
    const userId = await getDb().transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          displayName: kind === "school" ? null : displayName,
          privilege: kind === "school" ? "school_manager" : "teacher",
          keyChoice: kind === "school" ? "organizational" : "personal",
        })
        .returning({ id: users.id });
      if (!user) throw new Error("save");
      await tx.insert(identities).values({
        userId: user.id,
        provider: "email",
        providerAccountId: email,
        passwordHash: await hashPassword(String(body.verifier)),
        loginSalt: String(body.loginSalt),
        vaultSalt: String(body.vaultSalt),
      });
      if (kind === "school") {
        const [school] = await tx
          .insert(organizations)
          .values({ name: "School", setupComplete: false })
          .returning({ id: organizations.id });
        if (!school) throw new Error("save");
        await tx.insert(memberships).values({ organizationId: school.id, userId: user.id, role: "admin" });
        await tx.insert(subscriptions).values({
          organizationId: school.id,
          kind: "school_plan",
          status: "paused",
          monthlyAmountCents: 4000,
        });
        return { userId: user.id, schoolId: school.id };
      }
      return { userId: user.id, schoolId: null };
    });
    if (userId.schoolId) await ensureSchoolToolDefaults(userId.schoolId);
    if (kind === "teacher") await joinNewTeacherByEmail(userId.userId, email);
    await startSession(userId.userId);
    return Response.json({ userId: userId.userId, next: kind === "school" ? "/school/setup" : "/dashboard" });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return Response.json({ error: "An account with that email already exists. Sign in instead." }, { status: 409 });
    }
    throw error;
  }
}
