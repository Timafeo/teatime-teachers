import { connections, getDb } from "@teatime/db";
import { and, desc, eq } from "drizzle-orm";
import type { StoredConnection } from "../app/keys/key-manager";

export async function personalConnections(userId: string) {
  const rows = await getDb()
    .select()
    .from(connections)
    .where(and(eq(connections.ownerType, "user"), eq(connections.ownerId, userId), eq(connections.custody, "personal")))
    .orderBy(desc(connections.createdAt));

  const stored: StoredConnection[] = [];
  for (const row of rows) {
    const params = row.kdfParams as StoredConnection["kdfParams"] | null;
    if (!row.wrappedDek || !row.kdfSalt || !params) continue;
    stored.push({
      id: row.id,
      label: row.label,
      provider: row.provider,
      ciphertext: row.ciphertext,
      nonce: row.nonce,
      wrappedDek: row.wrappedDek,
      kdfSalt: row.kdfSalt,
      kdfParams: params,
    });
  }
  return stored;
}
