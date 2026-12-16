const MODEL_PATTERN = /^[A-Za-z0-9._:-]{1,80}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string) {
  return UUID_PATTERN.test(value);
}
const FILE_NAME_PATTERN = /^[A-Za-z0-9._-]{1,80}$/;

export type IncomingPart = {
  kind: "text" | "image";
  text: string;
  mimeType: string | null;
  filename: string | null;
};

export function readChatMessage(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if ("apiKey" in record || "password" in record || "vaultSecret" in record) return null;
  if (record.authorType !== "user" && record.authorType !== "assistant") return null;
  if (!Array.isArray(record.parts) || record.parts.length < 1 || record.parts.length > 6) return null;

  const parts: IncomingPart[] = [];
  for (const part of record.parts) {
    if (!part || typeof part !== "object") return null;
    const item = part as Record<string, unknown>;
    if (item.kind !== "text" && item.kind !== "image") return null;
    if (typeof item.text !== "string" || item.text.length < 1) return null;
    const filename = typeof item.filename === "string" && item.filename.length > 0 ? item.filename : null;
    const mimeType = typeof item.mimeType === "string" && item.mimeType.length <= 80 ? item.mimeType : null;
    const storedFile = item.kind === "text" && item.text.startsWith("data:") && filename !== null;
    if (item.kind === "text" && item.text.length > (storedFile ? 8_000_000 : 100_000)) return null;
    if (item.kind === "image") {
      const picture = item.text.startsWith("data:image/png") || item.text.startsWith("data:image/jpeg");
      if (!picture || item.text.length > 8_000_000) return null;
    }
    if (filename && item.text.startsWith("data:") && !mimeType) return null;
    if (filename && !FILE_NAME_PATTERN.test(filename)) return null;
    parts.push({ kind: item.kind, text: item.text, mimeType, filename });
  }
  const files = parts.filter((part) => part.filename && part.text.startsWith("data:"));
  if (files.length > 5) return null;
  const authorType: "user" | "assistant" = record.authorType === "assistant" ? "assistant" : "user";
  let model: string | null = null;
  if (typeof record.model === "string") {
    if (authorType !== "assistant" || !MODEL_PATTERN.test(record.model)) return null;
    model = record.model;
  }
  return { authorType, parts, model };
}

export function cleanName(value: unknown) {
  const name = String(value ?? "").trim();
  if (name.length < 1 || name.length > 80) return null;
  return name;
}

export function cleanInstructions(value: unknown) {
  const text = String(value ?? "").trim();
  if (text.length > 4000) return null;
  return text || "You are a helpful assistant for a teacher. Be clear, practical, and concise.";
}

export function cleanModel(value: unknown) {
  const model = String(value ?? "").trim();
  if (!MODEL_PATTERN.test(model)) return null;
  return model;
}

export function cleanTitle(value: unknown) {
  const title = String(value ?? "").trim().replace(/\s+/g, " ");
  if (title.length < 1 || title.length > 80) return null;
  return title;
}
