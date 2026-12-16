import { identities, users, getDb } from "@teatime/db";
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
  if (displayName.length < 1 || displayName.length > 80) {
    return Response.json({ error: "Enter the name you want teachers and schools to see." }, { status: 400 });
  }
  if (!validEmail(email)) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  if (!validSalt(body.loginSalt) || !validSalt(body.vaultSalt) || !validVerifier(body.verifier)) {
    return Response.json({ error: "The account could not be saved. Try again." }, { status: 400 });
  }

  try {
    const userId = await getDb().transaction(async (tx) => {
      const [user] = await tx.insert(users).values({ displayName }).returning({ id: users.id });
      if (!user) throw new Error("save");
      await tx.insert(identities).values({
        userId: user.id,
        provider: "email",
        providerAccountId: email,
        passwordHash: await hashPassword(String(body.verifier)),
        loginSalt: String(body.loginSalt),
        vaultSalt: String(body.vaultSalt),
      });
      return user.id;
    });
    await startSession(userId);
    return Response.json({ userId });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return Response.json({ error: "An account with that email already exists. Sign in instead." }, { status: 409 });
    }
    throw error;
  }
}
