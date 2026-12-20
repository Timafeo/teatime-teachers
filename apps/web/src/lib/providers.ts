import { ollamaModelId } from "@teatime/client-ai";

export const serviceProviders = [
  { id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1" },
  { id: "grok", label: "Grok", baseUrl: "https://api.x.ai/v1" },
  { id: "ollama", label: "Ollama", baseUrl: "" },
] as const;

export type ServiceProvider = (typeof serviceProviders)[number]["id"];

export const keySections = [
  {
    id: "ai",
    title: "AI",
    detail: "Chat, comments, pictures, and files.",
    providers: ["openai", "grok", "ollama"] as ServiceProvider[],
  },
  {
    id: "plagiarism",
    title: "Plagiarism detection",
    detail: "Checks for copied student work.",
    providers: [] as ServiceProvider[],
  },
  {
    id: "other",
    title: "Other services",
    detail: "Services besides AI and plagiarism detection.",
    providers: [] as ServiceProvider[],
  },
];
export type KeySource = "personal" | "school";

export type KeyOption = {
  id: string;
  provider: ServiceProvider;
  source: KeySource;
  label: string;
};

export function isServiceProvider(value: string): value is ServiceProvider {
  return serviceProviders.some((provider) => provider.id === value);
}

export function providerLabel(provider: string) {
  return serviceProviders.find((item) => item.id === provider)?.label ?? provider;
}

export function providerBaseUrl(provider: string) {
  return serviceProviders.find((item) => item.id === provider)?.baseUrl;
}

export function ollamaEndpoint(host: string, port: string) {
  const address = host.trim();
  const octet = "(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)";
  if (!new RegExp(`^${octet}\\.${octet}\\.${octet}\\.${octet}$`).test(address)) return null;
  const parsed = Number(port.trim());
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) return null;
  return `http://${address}:${parsed}/v1`;
}

export function ollamaLabel(host: string, port: string) {
  return `Ollama ${host.trim()}:${port.trim()}`;
}

function isLoopbackHost(host: string) {
  return host === "127.0.0.1" || host === "0.0.0.0";
}

/** School Ollama is called from inside Docker, so localhost becomes the host machine. */
export function ollamaSchoolTarget(host: string, port: string) {
  const endpoint = ollamaEndpoint(host, port);
  if (!endpoint) return null;
  const address = host.trim();
  const parsed = Number(port.trim());
  return {
    endpoint: isLoopbackHost(address) ? `http://host.docker.internal:${parsed}/v1` : endpoint,
    label: ollamaLabel(host, port),
  };
}

export function rewriteOllamaDockerHost(endpoint: string) {
  try {
    const url = new URL(endpoint);
    if (url.hostname === "host.docker.internal") return null;
    const port = url.port || "11434";
    return `http://host.docker.internal:${port}/v1`;
  } catch {
    return null;
  }
}

/** Personal calls use the saved secret as the key, except Ollama, where the secret is the address. */
export function callTarget(provider: string, opened: string) {
  if (provider === "ollama") return { apiKey: "ollama", baseUrl: opened.replace(/\/$/, "") };
  return { apiKey: opened, baseUrl: providerBaseUrl(provider) || "https://api.openai.com/v1" };
}

export function keyOptionLabel(provider: string, source: KeySource, schoolName: string | null) {
  const name = providerLabel(provider);
  return source === "personal" ? `${name} (personal)` : `${name} (${schoolName || "school"})`;
}

export function parseKeyOption(value: string): { provider: ServiceProvider; source: KeySource } | null {
  const normalized = value === "personal" ? "openai:personal" : value === "organizational" ? "openai:school" : value;
  const [provider, source] = normalized.split(":");
  if (!provider || !isServiceProvider(provider)) return null;
  if (source !== "personal" && source !== "school") return null;
  return { provider, source };
}

export function asksForPictureOrFile(text: string) {
  return /\b(picture|image|draw|sketch|illustrate|diagram|docx|pdf|xlsx|pptx|spreadsheet|powerpoint|word document)\b/i.test(text);
}
