import { agents, conversations, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { cleanModel, cleanTitle, isUuid } from "../../../../lib/chat-input";
import { conversationAgent, ownedConversation } from "../../../../lib/chat-store";
import { getCurrentUser } from "../../../../lib/session";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || "apiKey" in body || "password" in body) {
    return Response.json({ error: "The conversation could not be updated." }, { status: 400 });
  }

  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "That conversation was not found." }, { status: 404 });
  const conversation = await ownedConversation(user.id, id);
  if (!conversation) return Response.json({ error: "That conversation was not found." }, { status: 404 });

  const title = body.title === undefined ? undefined : cleanTitle(body.title);
  const model = body.model === undefined ? undefined : cleanModel(body.model);
  if (body.title !== undefined && !title) return Response.json({ error: "Add a shorter title." }, { status: 400 });
  if (body.model !== undefined && !model) return Response.json({ error: "Choose a model." }, { status: 400 });

  if (title) {
    await getDb().update(conversations).set({ title }).where(and(eq(conversations.id, id), eq(conversations.ownerUserId, user.id)));
  }
  if (model) {
    await getDb().update(conversations).set({ model }).where(eq(conversations.id, id));
    const agent = await conversationAgent(user.id, id);
    if (agent) await getDb().update(agents).set({ model }).where(eq(agents.id, agent.id));
  }
  return Response.json({ ok: true });
}
