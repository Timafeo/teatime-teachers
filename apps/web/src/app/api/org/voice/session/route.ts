import { capability, chooseModel, type PowerLevel } from "@teatime/client-ai";
import { NextResponse } from "next/server";
import { rejectsRawSecret } from "../../../../../lib/auth-request";
import { callEgress } from "../../../../../lib/egress";
import { isServiceProvider } from "../../../../../lib/providers";
import { readSchoolServices } from "../../../../../lib/school-catalog";
import { schoolKeyFor } from "../../../../../lib/school-key";
import { setSchoolStreak } from "../../../../../lib/school-media";
import { getCurrentUser } from "../../../../../lib/session";

const levels = new Set<PowerLevel>(["extreme", "high", "medium", "low"]);

function readVoiceHistory(value: unknown) {
  if (!Array.isArray(value)) return [];
  const turns: { role: "user" | "assistant"; text: string }[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const role = record.role === "assistant" ? "assistant" : record.role === "user" ? "user" : "";
    const text = typeof record.text === "string" ? record.text.replace(/\s+/g, " ").trim().slice(0, 2000) : "";
    if (!role || !text) continue;
    turns.push({ role, text });
    if (turns.length >= 128) break;
  }
  let total = turns.reduce((sum, turn) => sum + turn.text.length, 0);
  while (turns.length > 1 && total > 24_000) {
    total -= turns[0]?.text.length ?? 0;
    turns.shift();
  }
  return turns;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body) || "schoolKey" in body) {
    return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  }
  const provider = typeof body.provider === "string" && isServiceProvider(body.provider) ? body.provider : "";
  const level = typeof body.level === "string" && levels.has(body.level as PowerLevel) ? (body.level as PowerLevel) : null;
  if (provider !== "openai" || !level) {
    return NextResponse.json({ error: "That request is not available at the selected power level." }, { status: 400 });
  }
  const school = await schoolKeyFor(user.id, provider);
  if (!school) return NextResponse.json({ error: "The organizational key is not available." }, { status: 400 });
  const services = await readSchoolServices(school.schoolId);
  const ids = services.find((item) => item.provider === provider)?.ids ?? [];
  const model = chooseModel(ids, level, capability.liveVoice);
  if (!model) {
    return NextResponse.json({ error: "That request is not available at the selected power level." }, { status: 400 });
  }
  const instructions = typeof body.instructions === "string" ? body.instructions.slice(0, 8000) : "";
  const history = readVoiceHistory(body.history);
  const issued = await callEgress("/voice/ticket", {
    ciphertext: school.ciphertext,
    nonce: school.nonce,
    model,
    instructions,
    history,
  });
  const ticket = typeof issued?.ticket === "string" ? issued.ticket : "";
  if (!ticket) {
    await setSchoolStreak(school.schoolId, true);
    return NextResponse.json({ error: "Voice could not start." }, { status: 502 });
  }
  const origin = process.env.EGRESS_ORIGIN ?? "http://localhost:3001";
  const url = `${origin.replace(/^http/, "ws").replace(/\/$/, "")}/voice`;
  return NextResponse.json({ ticket, url, model });
}
