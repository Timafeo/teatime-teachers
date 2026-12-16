import { NextResponse } from "next/server";
import { rejectsRawSecret } from "../../../../../../../lib/auth-request";
import { isUuid } from "../../../../../../../lib/chat-input";
import { ownedConversation, saveFileReading } from "../../../../../../../lib/chat-store";
import { getCurrentUser } from "../../../../../../../lib/session";

export async function POST(request: Request, context: { params: Promise<{ id: string; messageId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body) || "schoolKey" in body) {
    return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  }
  const { id, messageId } = await context.params;
  if (!isUuid(id) || !isUuid(messageId) || !isUuid(String(body.partId ?? ""))) {
    return NextResponse.json({ error: "That conversation was not found." }, { status: 404 });
  }
  const conversation = await ownedConversation(user.id, id);
  if (!conversation) return NextResponse.json({ error: "That conversation was not found." }, { status: 404 });
  const fileReading = typeof body.fileReading === "string" ? body.fileReading : "";
  const saved = await saveFileReading({
    conversationId: conversation.id,
    messageId,
    partId: String(body.partId),
    fileReading,
  });
  if (!saved) return NextResponse.json({ error: "That file could not be kept." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
