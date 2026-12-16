import { capability, chooseModel, listOpenAiModels, ollamaModelId, streamOpenAiChat } from "@teatime/client-ai";
import { providerBaseUrl } from "./providers";

const testPrompt = "Reply with only the word ready.";

export async function personalModelIds(provider: string, opened: string) {
  if (provider === "ollama") return { ok: true as const, ids: [ollamaModelId] };
  return listOpenAiModels(opened, providerBaseUrl(provider));
}

export async function proveProviderKey(apiKey: string, provider: string) {
  if (provider === "ollama") return proveOllama(apiKey);
  const listed = await listOpenAiModels(apiKey, providerBaseUrl(provider));
  if (!listed.ok) throw new Error(listed.message);
  const model = chooseModel(listed.ids, "extreme", capability.textGeneration);
  if (!model) throw new Error("That key has no model that can write a reply.");
  let text = "";
  try {
    await streamOpenAiChat({
      apiKey,
      model,
      baseUrl: providerBaseUrl(provider),
      prompt: testPrompt,
      onDelta: (delta) => {
        text += delta;
      },
    });
  } catch {
    throw new Error("That key could not complete a test message.");
  }
  if (!text.trim()) throw new Error("That key could not complete a test message.");
}

async function proveOllama(baseUrl: string) {
  let text = "";
  try {
    await streamOpenAiChat({
      apiKey: "ollama",
      model: ollamaModelId,
      baseUrl,
      prompt: testPrompt,
      onDelta: (delta) => {
        text += delta;
      },
    });
  } catch (caught) {
    const detail = caught instanceof Error ? caught.message : "";
    if (detail.toLowerCase().includes("not found") || detail.toLowerCase().includes("model")) {
      throw new Error("Ollama answered, but gemma4:e4b is not available on that machine.");
    }
    throw new Error("The browser could not reach Ollama at that address.");
  }
  if (!text.trim()) throw new Error("Ollama did not return a test message.");
}
