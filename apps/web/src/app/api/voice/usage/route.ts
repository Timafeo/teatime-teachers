import { getDb, usageEvents } from "@teatime/db";
import { NextResponse } from "next/server";
import { rejectsRawSecret } from "../../../../lib/auth-request";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body)) {
    return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  }
  const model = typeof body.model === "string" ? body.model.slice(0, 80) : "";
  const provider = body.provider === "grok" ? "grok" : "openai";
  const status = body.status === "failed" ? "failed" : "completed";
  if (!model) return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  await getDb().insert(usageEvents).values({
    userId: user.id,
    toolId: "chat",
    provider,
    model,
    status,
  });
  return NextResponse.json({ ok: true });
}
