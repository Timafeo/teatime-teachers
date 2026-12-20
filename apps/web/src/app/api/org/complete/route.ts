import { capability, chooseModel, type PowerLevel } from "@teatime/client-ai";
import { postedImages } from "../../../../lib/school-media";
import { connections, getDb, organizations } from "@teatime/db";
import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAccountAccess, keyChoices } from "../../../../lib/account-access";
import { rejectsRawSecret } from "../../../../lib/auth-request";
import { callEgress, openEgress } from "../../../../lib/egress";
import { isServiceProvider } from "../../../../lib/providers";
import { getCurrentUser } from "../../../../lib/session";

const levels = new Set<PowerLevel>(["extreme", "high", "medium", "low"]);

async function addFailure(schoolId: string) {
  await getDb()
    .update(organizations)
    .set({ orgKeyFailStreak: sql`${organizations.orgKeyFailStreak} + 1` })
    .where(eq(organizations.id, schoolId));
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body) || "schoolKey" in body) {
    return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const context = typeof body.context === "string" ? body.context.trim() : "";
  const level = levels.has(body.level as PowerLevel) ? (body.level as PowerLevel) : null;
  if (!prompt || prompt.length > 100_000 || !level) {
    return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  }
  const provider = typeof body.provider === "string" && isServiceProvider(body.provider) ? body.provider : "";
  if (!provider) return NextResponse.json({ error: "That key is not available." }, { status: 400 });
  const images = postedImages(body.images);
  if (images === "invalid") return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  if (images !== "absent" && provider !== "openai" && provider !== "ollama") {
    return NextResponse.json({ error: "Pictures and files need an OpenAI key." }, { status: 400 });
  }
  const countStreak = body.countStreak !== false;
  const access = await getAccountAccess(user.id);
  const available = await keyChoices(user.id);
  if (!access?.schoolId || !available.options.some((option) => option.id === `${provider}:school`)) {
    return NextResponse.json({ error: "The organizational key is not available." }, { status: 400 });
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
  if (!sealed) return NextResponse.json({ error: "The organizational key is not available." }, { status: 400 });
  const listed = await callEgress("/models", { ciphertext: sealed.ciphertext, nonce: sealed.nonce, provider });
  const ids = Array.isArray(listed?.ids) ? listed.ids.filter((id): id is string => typeof id === "string") : null;
  if (!ids) {
    if (countStreak) await addFailure(access.schoolId);
    return NextResponse.json({ error: "The organizational key could not complete that request." }, { status: 502 });
  }
  const seeing = images !== "absent";
  const model = chooseModel(ids, level, seeing ? capability.multimodalInput : capability.textGeneration);
  if (!model) {
    return NextResponse.json({ error: "That request is not available at the selected power level." }, { status: 400 });
  }
  const fullPrompt = [context, prompt].filter(Boolean).join("\n\n").slice(-100_000);
  const upstream = await openEgress("/stream", {
    ciphertext: sealed.ciphertext,
    nonce: sealed.nonce,
    provider,
    model,
    prompt: fullPrompt,
    ...(seeing ? { images } : {}),
  });
  if (!upstream?.ok || !upstream.body) {
    if (countStreak) await addFailure(access.schoolId);
    return NextResponse.json({ error: "The organizational key could not complete that request." }, { status: 502 });
  }
  const schoolId = access.schoolId;
  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let sawText = false;
  let settled = false;
  const settle = async () => {
    if (settled) return;
    settled = true;
    if (!countStreak) return;
    if (sawText) {
      await getDb().update(organizations).set({ orgKeyFailStreak: 0 }).where(eq(organizations.id, schoolId));
      return;
    }
    await addFailure(schoolId);
  };
  const stream = new ReadableStream({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        if (pending.includes('"delta"')) sawText = true;
        await settle();
        controller.close();
        return;
      }
      pending += decoder.decode(value, { stream: true });
      if (pending.includes('"delta"')) sawText = true;
      if (pending.length > 64) pending = pending.slice(-32);
      controller.enqueue(value);
    },
    async cancel() {
      await reader.cancel().catch(() => undefined);
      await settle();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
