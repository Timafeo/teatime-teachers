import { capability, chooseModel, minimumLevel, powerLevels, type PowerLevel } from "@teatime/client-ai";
import { getDb, organizations } from "@teatime/db";
import { eq, sql } from "drizzle-orm";
import { callEgress, openEgress } from "./egress";
import { recordCustomToolUse } from "./custom-tools";
import { assertWorkflow, walkWorkflow, WorkflowError, type ToolWorkflow } from "./tool-steps";

const plainFailure = "The organizational key could not complete that request.";

async function addFailure(schoolId: string) {
  await getDb()
    .update(organizations)
    .set({ orgKeyFailStreak: sql`${organizations.orgKeyFailStreak} + 1` })
    .where(eq(organizations.id, schoolId));
}

async function clearFailure(schoolId: string) {
  await getDb().update(organizations).set({ orgKeyFailStreak: 0 }).where(eq(organizations.id, schoolId));
}

export async function openSchoolWorkflow(input: {
  workflow: ToolWorkflow;
  toolId: string;
  answers: Record<string, string>;
  level: PowerLevel;
  provider: string;
  modelIds: string[];
  schoolId: string;
  userId: string;
  ciphertext: string;
  nonce: string;
}) {
  try {
    assertWorkflow(input.workflow, input.answers);
  } catch (caught) {
    const message = caught instanceof WorkflowError ? caught.message : plainFailure;
    return Response.json({ error: message }, { status: 400 });
  }
  const model = chooseModel(input.modelIds, input.level, capability.textGeneration);
  if (!model) {
    const cover = minimumLevel(input.modelIds, capability.textGeneration);
    if (cover && powerLevels.indexOf(cover) < powerLevels.indexOf(input.level)) {
      return Response.json({ increase: true, level: cover }, { status: 409 });
    }
    return Response.json({ error: "Nothing at this power, or below it, can write that." }, { status: 400 });
  }
  const encoder = new TextEncoder();
  let attempted = false;
  const stream = new ReadableStream({
    async start(controller) {
      const send = (value: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(value)}\n\n`));
      try {
        await walkWorkflow(input.workflow, input.answers, {
          teacherLevel: input.level,
          modelFor: (level) => chooseModel(input.modelIds, level, capability.textGeneration),
          onProgress: (item) => send({ progress: item }),
          onDelta: (text) => send({ delta: text }),
          onModel: (value) => send({ model: value }),
          onCall: async (call) => {
            await recordCustomToolUse({
              userId: input.userId,
              organizationId: input.schoolId,
              toolId: input.toolId,
              connectionId: null,
              provider: input.provider,
              model: call.model,
              inputTokens: call.inputTokens,
              outputTokens: call.outputTokens,
              status: call.status,
            });
          },
          complete: async (step) => {
            attempted = true;
            const result = await callEgress("/complete", {
              ciphertext: input.ciphertext,
              nonce: input.nonce,
              provider: input.provider,
              model: step.model,
              messages: [
                { role: "system", content: step.role },
                { role: "user", content: step.request },
              ],
            });
            const text = typeof result?.text === "string" ? result.text : "";
            const used = typeof result?.model === "string" ? result.model : step.model;
            return { text, model: used, inputTokens: null, outputTokens: null };
          },
          stream: async (step) => {
            attempted = true;
            const upstream = await openEgress("/stream", {
              ciphertext: input.ciphertext,
              nonce: input.nonce,
              provider: input.provider,
              model: step.model,
              messages: [
                { role: "system", content: step.role },
                { role: "user", content: step.request },
              ],
            });
            return readVisible(upstream, step.model, send);
          },
        });
        await clearFailure(input.schoolId);
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      } catch (caught) {
        if (attempted) await addFailure(input.schoolId).catch(() => undefined);
        const message = caught instanceof WorkflowError && caught.kind === "check" ? caught.message : plainFailure;
        send({ error: message });
      } finally {
        controller.close();
      }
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

async function readVisible(upstream: Response | null, fallbackModel: string, send: (value: unknown) => void) {
  if (!upstream?.ok || !upstream.body) return { text: "", model: fallbackModel, inputTokens: null, outputTokens: null };
  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let model = fallbackModel;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (data === "[DONE]") continue;
      try {
        const payload = JSON.parse(data) as { delta?: string; model?: string };
        if (payload.model) {
          model = payload.model;
          send({ model });
        }
        if (payload.delta) {
          text += payload.delta;
          send({ delta: payload.delta });
        }
      } catch {
        // A broken provider chunk is skipped.
      }
    }
  }
  return { text, model, inputTokens: null, outputTokens: null };
}
