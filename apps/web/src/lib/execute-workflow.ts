import { capability, chooseModel, isPowerLevel, minimumLevel, streamOpenAiChat, type PowerLevel } from "@teatime/client-ai";
import { readOrgChatStream } from "./org-stream";
import { publicPath } from "./public-path";
import { assertWorkflow, walkWorkflow, type ToolWorkflow, type TrailItem } from "./tool-steps";

export async function executeWorkflow(options: {
  workflow: ToolWorkflow;
  toolId: string;
  answers: Record<string, string>;
  level: PowerLevel;
  provider: string;
  endpoint: string;
  personal: { apiKey: string; baseUrl: string; models: string[]; connectionId: string | null; usagePath: string } | null;
  onStart: () => void;
  onProgress: (item: TrailItem) => void;
  onDelta: (text: string) => void;
  onModel: (model: string) => void;
  onIncrease: (level: PowerLevel) => Promise<boolean>;
}) {
  assertWorkflow(options.workflow, options.answers);
  let level = options.level;
  if (!options.personal) {
    const send = (next: PowerLevel) =>
      fetch(publicPath(options.endpoint), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolId: options.toolId, provider: options.provider, level: next, answers: options.answers }),
      });
    let response = await send(level);
    if (response.status === 409) {
      const body = (await response.json().catch(() => null)) as { level?: string } | null;
      if (!body?.level || !isPowerLevel(body.level)) throw new Error("Nothing at this power, or below it, can write that.");
      const accepted = await options.onIncrease(body.level);
      if (!accepted) return "declined" as const;
      level = body.level;
      response = await send(level);
    }
    if (!response.ok) {
      await readOrgChatStream(response, { onDelta: () => undefined });
    }
    options.onStart();
    await readOrgChatStream(response, {
      onProgress: options.onProgress,
      onDelta: options.onDelta,
      onModel: options.onModel,
    });
    return "done" as const;
  }
  const personal = options.personal;
  if (!chooseModel(personal.models, level, capability.textGeneration)) {
    const cover = minimumLevel(personal.models, capability.textGeneration);
    if (!cover) throw new Error("Nothing at this power, or below it, can write that.");
    const accepted = await options.onIncrease(cover);
    if (!accepted) return "declined" as const;
    level = cover;
  }
  options.onStart();
  await walkWorkflow(options.workflow, options.answers, {
    teacherLevel: level,
    modelFor: (next) => chooseModel(personal.models, next, capability.textGeneration),
    onProgress: options.onProgress,
    onDelta: options.onDelta,
    onModel: options.onModel,
    onCall: async (call) => {
      await fetch(publicPath(personal.usagePath), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toolId: options.toolId,
          provider: options.provider,
          model: call.model,
          connectionId: personal.connectionId,
          inputTokens: call.inputTokens,
          outputTokens: call.outputTokens,
          status: call.status,
        }),
      }).catch(() => undefined);
    },
    complete: (input) => personalCall(personal, input, false, options.onDelta),
    stream: (input) => personalCall(personal, input, true, options.onDelta),
  });
  return "done" as const;
}

async function personalCall(
  personal: { apiKey: string; baseUrl: string },
  input: { role: string; request: string; model: string },
  streamToPage: boolean,
  onDelta: (text: string) => void,
) {
  let text = "";
  const usage = await streamOpenAiChat({
    apiKey: personal.apiKey,
    model: input.model,
    baseUrl: personal.baseUrl,
    includeUsage: true,
    messages: [
      { role: "system", content: input.role },
      { role: "user", content: input.request },
    ],
    onDelta: (delta) => {
      text += delta;
      if (streamToPage) onDelta(delta);
    },
  });
  return {
    text,
    model: input.model,
    inputTokens: usage?.inputTokens ?? null,
    outputTokens: usage?.outputTokens ?? null,
  };
}
