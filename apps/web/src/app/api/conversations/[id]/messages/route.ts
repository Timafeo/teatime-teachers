import { isUuid, readChatMessage } from "../../../../../lib/chat-input";
import { ownedConversation, saveMessage } from "../../../../../lib/chat-store";
import { getCurrentUser } from "../../../../../lib/session";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });

  const parsed = readChatMessage(await request.json().catch(() => null));
  if (!parsed) return Response.json({ error: "That message could not be saved." }, { status: 400 });

  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "That conversation was not found." }, { status: 404 });
  const conversation = await ownedConversation(user.id, id);
  if (!conversation) return Response.json({ error: "That conversation was not found." }, { status: 404 });

  const saved = await saveMessage({
    conversationId: conversation.id,
    authorType: parsed.authorType,
    authorId: parsed.authorType === "user" ? user.id : null,
    model: parsed.model,
    parts: parsed.parts,
  });
  return Response.json({ id: saved.id, partIds: saved.partIds }, { status: 201 });
}
