import { getAccountAccess } from "../../../../lib/account-access";
import { verifyPassword } from "../../../../lib/passwords";
import { startSession } from "../../../../lib/session";
import {
  cleanEmail,
  emailIdentity,
  readJsonObject,
  rejectsRawSecret,
  validEmail,
  validVerifier,
} from "../../../../lib/auth-request";

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body || rejectsRawSecret(body)) {
    return Response.json({ error: "The password has to stay in this browser." }, { status: 400 });
  }

  const email = cleanEmail(body.email);
  const mismatch = { error: "That email and password did not match." };
  if (!validEmail(email) || !validVerifier(body.verifier)) {
    return Response.json(mismatch, { status: 401 });
  }

  const identity = await emailIdentity(email);
  const unknownAccountHash =
    "scrypt$BmbSd-xcID9ASKLMgKkCIw$Rg-ZZbsOemRHgoM7KNkX9QaHkvqrocbDA9Wy8889wtrrGwWykwq8xR7sLUZKIfUB2RJIfw9xgK6j8cxOqUMFxw";
  const hash = identity?.passwordHash ?? unknownAccountHash;
  const matches = await verifyPassword(String(body.verifier), hash);
  if (!identity?.passwordHash || !matches) return Response.json(mismatch, { status: 401 });

  await startSession(identity.userId);
  const access = await getAccountAccess(identity.userId);
  const next = access?.privilege === "school_manager" && access.setupComplete === false ? "/school/setup" : "/dashboard";
  return Response.json({ userId: identity.userId, next });
}
