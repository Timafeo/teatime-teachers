import { cleanEmail, decoySalts, emailIdentity, validEmail } from "../../../../lib/auth-request";

export async function GET(request: Request) {
  const email = cleanEmail(new URL(request.url).searchParams.get("email"));
  if (!validEmail(email)) return Response.json({ error: "Enter a valid email address." }, { status: 400 });

  const identity = await emailIdentity(email);
  if (!identity?.loginSalt || !identity.vaultSalt) return Response.json(decoySalts(email));
  return Response.json({ loginSalt: identity.loginSalt, vaultSalt: identity.vaultSalt });
}
