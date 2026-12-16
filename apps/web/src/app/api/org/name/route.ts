import { capability, chatNameInstruction, chatNameSchema, chooseModel, parseChatName } from "@teatime/client-ai";
import { connections, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAccountAccess, keyChoices } from "../../../../lib/account-access";
import { rejectsRawSecret } from "../../../../lib/auth-request";
import { callEgress } from "../../../../lib/egress";
import { isServiceProvider } from "../../../../lib/providers";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ name: null }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body) || "schoolKey" in body) return NextResponse.json({ name: null }, { status: 400 });
  const provider = typeof body.provider === "string" && isServiceProvider(body.provider) ? body.provider : "";
  const transcript = typeof body.transcript === "string" ? body.transcript.trim().slice(-12000) : "";
  if (!provider || transcript.length < 2) return NextResponse.json({ name: null });
  const access = await getAccountAccess(user.id);
  const available = await keyChoices(user.id);
  if (!access?.schoolId || !available.options.some((option) => option.id === `${provider}:school`)) {
    return NextResponse.json({ name: null });
  }
  const [sealed] = await getDb()
    .select({ ciphertext: connections.ciphertext, nonce: connections.nonce })
    .from(connections)
    .where(
      and(
        eq(connections.ownerType, "organization"),
        eq(connections.ownerId, access.schoolId),
        eq(connections.custody, "school"),
        eq(connections.provider, provider),
      ),
    )
    .limit(1);
  if (!sealed) return NextResponse.json({ name: null });
  const listed = await callEgress("/models", { ciphertext: sealed.ciphertext, nonce: sealed.nonce, provider });
  const ids = Array.isArray(listed?.ids) ? listed.ids.filter((id): id is string => typeof id === "string") : null;
  const model = ids ? chooseModel(ids, "low", capability.textGeneration) : "";
  if (!model) return NextResponse.json({ name: null });
  const result = await callEgress("/complete", {
    ciphertext: sealed.ciphertext,
    nonce: sealed.nonce,
    provider,
    model,
    schemaName: "chat_name",
    schema: chatNameSchema,
    messages: [
      { role: "system", content: chatNameInstruction },
      { role: "user", content: transcript },
    ],
  });
  const name = parseChatName(typeof result?.text === "string" ? result.text : "");
  return NextResponse.json({ name });
}
