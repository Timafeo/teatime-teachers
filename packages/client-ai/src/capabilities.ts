/**
 * Capabilities are the shared language for every provider.
 * A feature asks for what it needs, and we pick a model that has all of it.
 * OpenAI's model list does not include this, so each provider fills it in
 * from the model id. The same gap is why the AI Services plugin hardcodes it.
 */

export const capability = {
  chatHistory: "chat_history",
  functionCalling: "function_calling",
  imageGeneration: "image_generation",
  fileGeneration: "file_generation",
  multimodalInput: "multimodal_input",
  multimodalOutput: "multimodal_output",
  liveVoice: "live_voice",
  textGeneration: "text_generation",
  textToSpeech: "text_to_speech",
  webSearch: "web_search",
} as const;

export type Capability = (typeof capability)[keyof typeof capability];

/** The only local model until strengths are chosen per machine. */
export const ollamaModelId = "gemma4:e4b";

export type ModelCard = {
  provider: "openai";
  id: string;
  capabilities: Capability[];
};

const CHAT_PREFIXES = ["gpt-", "o1", "o3", "o4", "chatgpt-"];
const FILE_PREFIXES = ["gpt-4o", "gpt-4.1", "gpt-5", "gpt-6", "o1", "o3", "o4", "chatgpt-"];

function startsWithOne(name: string, prefixes: string[]) {
  return prefixes.some((prefix) => name.startsWith(prefix));
}

function hasAny(name: string, markers: string[]) {
  return markers.some((marker) => name.includes(marker));
}

/** A live session model. Whisper, transcription, and read-aloud voices do not count. */
export function isLiveVoiceModel(modelId: string) {
  const name = modelId.toLowerCase();
  if (name.includes("transcri") || name.includes("whisper") || name.includes("translate") || name.includes("tts")) return false;
  // Older mini preview ids are listed on keys, and the live session API rejects them.
  if (name.includes("mini") && name.includes("realtime") && (name.includes("preview") || name.includes("gpt-4o"))) return false;
  return name.includes("realtime") || name.includes("gpt-live");
}

export function openAiCapabilities(modelId: string): Capability[] {
  const name = modelId.toLowerCase();
  // gemma4 can read pictures. It does not make pictures or read documents.
  if (name === ollamaModelId) return [capability.textGeneration, capability.chatHistory, capability.multimodalInput];
  if (isLiveVoiceModel(name)) return [capability.liveVoice];

  if (
    name.startsWith("ft:") ||
    hasAny(name, [
      "embedding",
      "whisper",
      "moderation",
      "realtime",
      "transcri",
      "search",
      "babbage",
      "davinci",
      "curie",
      "ada",
      "sora",
      "instruct",
    ])
  ) {
    return [];
  }

  if (name.startsWith("grok")) {
    return [capability.textGeneration, capability.chatHistory, capability.functionCalling];
  }

  if (name.includes("tts")) return [capability.textToSpeech];
  if (name.includes("dall-e") || name.includes("dalle") || name.includes("image")) {
    return [capability.imageGeneration];
  }
  if (name.includes("audio")) return [capability.textGeneration, capability.multimodalOutput];

  const chat = name === "chat-latest" || startsWithOne(name, CHAT_PREFIXES);
  if (!chat) return [];

  const capabilities: Capability[] = [
    capability.textGeneration,
    capability.chatHistory,
    capability.functionCalling,
  ];
  if (startsWithOne(name, ["gpt-4o", "gpt-4.1", "gpt-5", "gpt-6"])) {
    capabilities.push(capability.multimodalInput);
  }
  // These families can run the Responses code interpreter, which is what
  // actually returns a Word document or other file. A chat reply cannot.
  if (name === "chat-latest" || startsWithOne(name, FILE_PREFIXES)) {
    capabilities.push(capability.fileGeneration);
  }
  return capabilities;
}

export function openAiModelCard(id: string): ModelCard {
  return { provider: "openai", id, capabilities: openAiCapabilities(id) };
}

export function modelHas(modelId: string, needed: Capability) {
  return openAiCapabilities(modelId).includes(needed);
}

export function modelsWith(ids: string[], needed: Capability[]) {
  return ids.filter((id) => needed.every((item) => modelHas(id, item)));
}

export function preferredFileModel(ids: string[]) {
  const files = modelsWith(ids, [capability.fileGeneration]);
  return (
    files.find((id) => id === "gpt-4o-mini") ??
    files.find((id) => id === "gpt-4o") ??
    files.find((id) => id.includes("mini")) ??
    files[0] ??
    ""
  );
}
