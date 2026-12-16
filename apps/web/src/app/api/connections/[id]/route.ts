import { connections, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "../../../../lib/session";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await context.params;

  const removed = await getDb()
    .delete(connections)
    .where(
      and(
        eq(connections.id, id),
        eq(connections.ownerType, "user"),
        eq(connections.ownerId, user.id),
        eq(connections.custody, "personal"),
      ),
    )
    .returning({ id: connections.id });

  if (removed.length === 0) return Response.json({ error: "Key not found." }, { status: 404 });
  return Response.json({ ok: true });
}
