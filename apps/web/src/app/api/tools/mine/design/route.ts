import { capability, chooseModel, toolProposalSchema } from "@teatime/client-ai";
import { NextResponse } from "next/server";
import { customToolsOpen } from "../../../../../lib/account-access";
import { rejectsRawSecret } from "../../../../../lib/auth-request";
import { callEgress } from "../../../../../lib/egress";
import { isServiceProvider } from "../../../../../lib/providers";
import { schoolKeyFor } from "../../../../../lib/school-key";
import { getCurrentUser } from "../../../../../lib/session";

function readTurns(value: unknown) {
  if (!Array.isArray(value)) return null;
  const turns: { role: "system" | "user" | "assistant"; content: string }[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const record = item as Record<string, unknown>;
    const role = record.role === "system" || record.role === "user" || record.role === "assistant" ? record.role : null;
    const content = typeof record.content === "string" ? record.content.replace(/\s+/g, " ").trim() : "";
    if (!role || content.length < 1 || content.length > 12000) return null;
    turns.push({ role, content });
    if (turns.length > 12) return null;
  }
  return turns.length > 0 ? turns : null;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!(await customToolsOpen(user.id))) {
    return NextResponse.json({ error: "Your school has not connected this tool to your account." }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body) || "schoolKey" in body) {
    return NextResponse.json({ error: "That description could not be turned into a tool." }, { status: 400 });
  }
  const provider = typeof body.provider === "string" && isServiceProvider(body.provider) ? body.provider : "";
  const messages = readTurns(body.messages);
  if (!provider || !messages) return NextResponse.json({ error: "That description could not be turned into a tool." }, { status: 400 });
  const school = await schoolKeyFor(user.id, provider);
  if (!school) return NextResponse.json({ error: "The organizational key is not available." }, { status: 400 });
  const listed = await callEgress("/models", { ciphertext: school.ciphertext, nonce: school.nonce, provider });
  const ids = Array.isArray(listed?.ids) ? listed.ids.filter((id): id is string => typeof id === "string") : null;
  const model = ids ? chooseModel(ids, "low", capability.textGeneration) : "";
  if (!model) return NextResponse.json({ error: "That description could not be turned into a tool." }, { status: 400 });
  const result = await callEgress("/complete", {
    ciphertext: school.ciphertext,
    nonce: school.nonce,
    provider,
    model,
    schemaName: "tool_proposal",
    schema: toolProposalSchema,
    messages,
  });
  const text = typeof result?.text === "string" ? result.text : "";
  if (!text) return NextResponse.json({ error: "That description could not be turned into a tool." }, { status: 502 });
  return NextResponse.json({ text });
}
