import { connections, getDb } from "@teatime/db";
import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../../lib/session";
import type { StoredConnection } from "../keys/key-manager";
import { TryPrompt } from "./try-prompt";

export default async function TryPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const rows = await getDb()
    .select()
    .from(connections)
    .where(and(eq(connections.ownerType, "user"), eq(connections.ownerId, user.id), eq(connections.custody, "personal")))
    .orderBy(desc(connections.createdAt));

  const stored: StoredConnection[] = rows.flatMap((row) => {
    const params = row.kdfParams as StoredConnection["kdfParams"] | null;
    if (!row.wrappedDek || !row.kdfSalt || !params) return [];
    return [
      {
        id: row.id,
        label: row.label,
        provider: row.provider,
        ciphertext: row.ciphertext,
        nonce: row.nonce,
        wrappedDek: row.wrappedDek,
        kdfSalt: row.kdfSalt,
        kdfParams: params,
      },
    ];
  });

  return (
    <main>
      <h1>Try a prompt</h1>
      <p>The request goes from this browser to OpenAI. The server does not see the key or the prompt.</p>
      {stored.length === 0 ? (
        <p>
          <Link href="/settings?section=keys">Add a personal OpenAI key first.</Link>
        </p>
      ) : (
        <TryPrompt userId={user.id} connections={stored} />
      )}
    </main>
  );
}
