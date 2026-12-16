import { getCurrentUser } from "../../../lib/session";
import { cleanInstructions, cleanModel, cleanName } from "../../../lib/chat-input";
import { createChatbot, openNewChat } from "../../../lib/chat-store";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || "apiKey" in body || "password" in body) {
    return Response.json({ error: "The chatbot could not be saved." }, { status: 400 });
  }
  if (body.blank === true) {
    const conversationId = await openNewChat(user.id);
    return Response.json({ conversationId }, { status: 201 });
  }
  const name = cleanName(body.name);
  const instructions = cleanInstructions(body.instructions);
  const model = cleanModel(body.model);
  if (!name || instructions === null || !model) {
    return Response.json({ error: "Add a name and choose a model." }, { status: 400 });
  }

  const created = await createChatbot({ userId: user.id, name, instructions, model });
  return Response.json(created, { status: 201 });
}
