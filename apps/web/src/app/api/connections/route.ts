import { connections, getDb } from "@teatime/db";
import { and, desc, eq } from "drizzle-orm";
import { readSealedKey } from "../../../lib/connection-input";
import { getCurrentUser } from "../../../lib/session";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });

  const rows = await getDb()
    .select({
      id: connections.id,
      label: connections.label,
      provider: connections.provider,
      ciphertext: connections.ciphertext,
      nonce: connections.nonce,
      wrappedDek: connections.wrappedDek,
      kdfSalt: connections.kdfSalt,
      kdfParams: connections.kdfParams,
    })
    .from(connections)
    .where(and(eq(connections.ownerType, "user"), eq(connections.ownerId, user.id), eq(connections.custody, "personal")))
    .orderBy(desc(connections.createdAt));

  return Response.json({
    connections: rows.map((row) => ({
      id: row.id,
      label: row.label,
      provider: row.provider,
      ciphertext: row.ciphertext,
      nonce: row.nonce,
      wrappedDek: row.wrappedDek ?? "",
      kdfSalt: row.kdfSalt ?? "",
      kdfParams: row.kdfParams,
    })),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });

  const parsed = readSealedKey(await request.json().catch(() => null));
  if (!parsed) return Response.json({ error: "The key was not sealed in the browser." }, { status: 400 });

  const [created] = await getDb()
    .insert(connections)
    .values({
      ownerType: "user",
      ownerId: user.id,
      provider: parsed.provider,
      label: parsed.label,
      custody: "personal",
      ciphertext: parsed.sealed.ciphertext,
      nonce: parsed.sealed.nonce,
      wrappedDek: parsed.sealed.wrappedDek,
      kdfSalt: parsed.sealed.kdfSalt,
      kdfParams: parsed.sealed.kdfParams,
    })
    .returning({ id: connections.id, label: connections.label });

  return Response.json({ connection: created }, { status: 201 });
}
