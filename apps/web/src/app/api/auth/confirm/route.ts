import { verifyPassword } from "../../../../lib/passwords";
import { getCurrentUser } from "../../../../lib/session";
import { emailIdentity, readJsonObject, rejectsRawSecret, validVerifier } from "../../../../lib/auth-request";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });

  const body = await readJsonObject(request);
  if (!body || rejectsRawSecret(body) || !validVerifier(body.verifier)) {
    return Response.json({ error: "The password has to stay in this browser." }, { status: 400 });
  }

  const identity = await emailIdentity(user.email);
  if (!identity?.passwordHash || !(await verifyPassword(String(body.verifier), identity.passwordHash))) {
    return Response.json({ error: "That password does not match this account." }, { status: 401 });
  }
  return Response.json({ ok: true });
}
