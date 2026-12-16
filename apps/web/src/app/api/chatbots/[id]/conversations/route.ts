import { isUuid } from "../../../../../lib/chat-input";
import { getCurrentUser } from "../../../../../lib/session";
import { createConversation, ownedAgent } from "../../../../../lib/chat-store";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });

  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "That chatbot was not found." }, { status: 404 });
  const agent = await ownedAgent(user.id, id);
  if (!agent) return Response.json({ error: "That chatbot was not found." }, { status: 404 });

  const conversationId = await createConversation({ userId: user.id, agentId: agent.id, model: agent.model });
  return Response.json({ conversationId }, { status: 201 });
}
