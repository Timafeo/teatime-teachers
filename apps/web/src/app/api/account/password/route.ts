import { connections, getDb, identities } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { readRewrappedKey } from "../../../../lib/connection-input";
import { rejectsRawSecret, validVerifier } from "../../../../lib/auth-request";
import { hashPassword, verifyPassword } from "../../../../lib/passwords";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body)) {
    return Response.json({ error: "The password has to stay in this browser." }, { status: 400 });
  }
  if (!validVerifier(body.currentVerifier) || !validVerifier(body.nextVerifier) || body.currentVerifier === body.nextVerifier) {
    return Response.json({ error: "Choose a different password." }, { status: 400 });
  }
  const incoming = Array.isArray(body.keys) ? body.keys.map(readRewrappedKey) : null;
  if (!incoming || incoming.some((item) => !item)) {
    return Response.json({ error: "The keys could not be protected with the new password." }, { status: 400 });
  }
  const resealed = incoming.filter((item): item is NonNullable<typeof item> => Boolean(item));

  const [identity] = await getDb()
    .select({ id: identities.id, passwordHash: identities.passwordHash })
    .from(identities)
    .where(and(eq(identities.userId, user.id), eq(identities.provider, "email")))
    .limit(1);
  if (!identity?.passwordHash || !(await verifyPassword(String(body.currentVerifier), identity.passwordHash))) {
    return Response.json({ error: "That password did not match." }, { status: 400 });
  }

  const owned = await getDb()
    .select({ id: connections.id })
    .from(connections)
    .where(and(eq(connections.ownerType, "user"), eq(connections.ownerId, user.id), eq(connections.custody, "personal")));
  const ownedIds = new Set(owned.map((row) => row.id));
  if (resealed.length !== ownedIds.size || resealed.some((item) => !ownedIds.has(item.id))) {
    return Response.json({ error: "The keys could not be protected with the new password." }, { status: 400 });
  }

  const nextHash = await hashPassword(String(body.nextVerifier));
  await getDb().transaction(async (tx) => {
    await tx.update(identities).set({ passwordHash: nextHash }).where(eq(identities.id, identity.id));
    for (const item of resealed) {
      await tx
        .update(connections)
        .set({
          ciphertext: item.sealed.ciphertext,
          nonce: item.sealed.nonce,
          wrappedDek: item.sealed.wrappedDek,
          kdfSalt: item.sealed.kdfSalt,
          kdfParams: item.sealed.kdfParams,
        })
        .where(and(eq(connections.id, item.id), eq(connections.ownerId, user.id), eq(connections.custody, "personal")));
    }
  });
  return Response.json({ ok: true });
}
