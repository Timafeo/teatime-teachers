import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { attachVoice, issueVoiceTicket } from "./voice.ts";

const port = Number(process.env.PORT ?? 3001);
const bindHost = process.env.BIND_HOST ?? "127.0.0.1";

function sealSecret() {
  const secret = process.env.EGRESS_SEAL_SECRET;
  if (!secret) return null;
  return createHash("sha256").update(secret).digest();
}

function authorized(request: IncomingMessage) {
  const expected = process.env.EGRESS_AUTH;
  if (!expected) return false;
  return request.headers["x-egress-auth"] === expected;
}

function send(response: ServerResponse, status: number, body: Record<string, unknown>) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  return JSON.parse(text) as Record<string, unknown>;
}

function seal(key: string) {
  const secret = sealSecret();
  if (!secret) return null;
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret, nonce);
  const ciphertext = Buffer.concat([cipher.update(key, "utf8"), cipher.final(), cipher.getAuthTag()]);
  return { ciphertext: ciphertext.toString("base64"), nonce: nonce.toString("base64") };
}

function open(ciphertext: string, nonce: string) {
  const secret = sealSecret();
  if (!secret) return null;
  const packed = Buffer.from(ciphertext, "base64");
  const tag = packed.subarray(packed.length - 16);
  const data = packed.subarray(0, packed.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", secret, Buffer.from(nonce, "base64"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

function providerBase(provider: string) {
  if (provider === "openai") return "https://api.openai.com/v1";
  if (provider === "grok") return "https://api.x.ai/v1";
  return null;
}

function ollamaBase(opened: string) {
  let url: URL;
  try {
    url = new URL(opened.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:") return null;
  if (url.username || url.password || url.search || url.hash) return null;
  if (url.pathname !== "/v1" && url.pathname !== "/v1/") return null;
  const host = url.hostname;
  const octet = "(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)";
  const ipv4 = new RegExp(`^${octet}\\.${octet}\\.${octet}\\.${octet}$`).test(host);
  if (host !== "host.docker.internal" && !ipv4) return null;
  const port = url.port ? Number(url.port) : 80;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return `http://${host}:${port}/v1`;
}

function providerCall(provider: string, opened: string) {
  if (provider === "ollama") {
    const base = ollamaBase(opened);
    return base ? { key: "ollama", base } : null;
  }
  const base = providerBase(provider);
  return opened && base ? { key: opened, base } : null;
}

const OLLAMA_TEXT_MODEL = "gemma4:e4b";

type VisionContent = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

type ProviderMessage = { role: "system" | "user" | "assistant"; content: string | VisionContent[] };

function postedImages(body: Record<string, unknown>) {
  if (body.images == null) return [] as { dataUrl: string }[];
  if (!Array.isArray(body.images) || body.images.length < 1 || body.images.length > 5) return null;
  const images: { dataUrl: string }[] = [];
  for (const item of body.images) {
    if (!item || typeof item !== "object") return null;
    const dataUrl = typeof (item as { dataUrl?: unknown }).dataUrl === "string" ? (item as { dataUrl: string }).dataUrl : "";
    if ((!dataUrl.startsWith("data:image/png") && !dataUrl.startsWith("data:image/jpeg")) || dataUrl.length > 8_000_000) return null;
    images.push({ dataUrl });
  }
  return images;
}

function attachImages(messages: ProviderMessage[], images: { dataUrl: string }[]) {
  if (images.length === 0) return messages;
  const next = messages.map((message) => ({ ...message }));
  let index = -1;
  for (let cursor = next.length - 1; cursor >= 0; cursor -= 1) {
    if (next[cursor].role === "user") {
      index = cursor;
      break;
    }
  }
  if (index < 0) {
    next.push({ role: "user", content: "" });
    index = next.length - 1;
  }
  const text = typeof next[index].content === "string" ? next[index].content : "";
  next[index] = {
    role: "user",
    content: [
      { type: "text", text: text.slice(0, 100_000) },
      ...images.map((image) => ({ type: "image_url" as const, image_url: { url: image.dataUrl } })),
    ],
  };
  return next;
}

function readMessages(body: Record<string, unknown>, prompt: string): ProviderMessage[] {
  if (Array.isArray(body.messages)) {
    const messages: ProviderMessage[] = [];
    for (const item of body.messages) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const role = record.role === "system" || record.role === "user" || record.role === "assistant" ? record.role : null;
      const content = typeof record.content === "string" ? record.content.slice(0, 12000) : "";
      if (role && content) messages.push({ role, content });
      if (messages.length >= 6) break;
    }
    if (messages.length > 0) return messages;
  }
  return prompt ? [{ role: "user", content: prompt }] : [];
}

async function complete(
  key: string,
  model: string,
  base: string,
  messages: ProviderMessage[],
  schemaName?: string,
  schema?: unknown,
) {
  const payload: Record<string, unknown> = { model, stream: false, messages };
  if (schemaName && schema && typeof schema === "object" && !base.startsWith("http://")) {
    payload.response_format = {
      type: "json_schema",
      json_schema: { name: schemaName, strict: true, schema },
    };
  }
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const text = body.choices?.[0]?.message?.content?.trim() ?? "";
  return text ? { text, model } : null;
}

async function streamComplete(key: string, model: string, base: string, messages: ProviderMessage[], response: ServerResponse) {
  const upstream = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, stream: true, messages }),
  });
  if (!upstream.ok || !upstream.body) {
    send(response, 502, { ok: false });
    return;
  }
  response.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
  });
  response.write(`data: ${JSON.stringify({ model })}\n\n`);
  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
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
      if (data === "[DONE]") {
        response.write("data: [DONE]\n\n");
        response.end();
        return;
      }
      try {
        const payload = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] };
        const delta = payload.choices?.[0]?.delta?.content;
        if (delta) response.write(`data: ${JSON.stringify({ delta })}\n\n`);
      } catch {
        // A broken provider chunk is skipped. The key is never written out.
      }
    }
  }
  response.write("data: [DONE]\n\n");
  response.end();
}

function pickTextModel(ids: string[], provider = "") {
  if (provider === "ollama") {
    return ids.includes(OLLAMA_TEXT_MODEL) ? OLLAMA_TEXT_MODEL : ids.find((id) => !/embed/i.test(id)) ?? OLLAMA_TEXT_MODEL;
  }
  const usable = ids.filter((id) => {
    const name = id.toLowerCase();
    if (/embed|whisper|tts|audio|realtime|image|moderation|dall-e|transcribe/.test(name)) return false;
    return /^(gpt-|grok|o1|o3|o4)|chat/.test(name);
  });
  return usable.find((id) => id.toLowerCase().includes("mini")) ?? usable[0] ?? "";
}

async function makeImage(key: string, model: string, prompt: string) {
  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt: prompt.slice(0, 12000), n: 1, size: "1024x1024" }),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { data?: { b64_json?: string }[] };
  const encoded = body.data?.[0]?.b64_json;
  if (!encoded) return null;
  const dataUrl = `data:image/png;base64,${encoded}`;
  if (dataUrl.length > 8_000_000) return null;
  return { dataUrl, model };
}

const EDIT_LINE = "The supplied pictures are the pictures to change. Nothing the teacher did not ask to change should be replaced.";
const REFERENCE_LINE =
  "The supplied pictures are the references, including the original. Use their style, clothing, and setting. Follow the teacher's words for what is new.";

function editBytes(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  if (comma < 0 || dataUrl.length > 8_000_000) return null;
  if (!dataUrl.startsWith("data:image/png") && !dataUrl.startsWith("data:image/jpeg")) return null;
  const binary = Buffer.from(dataUrl.slice(comma + 1), "base64");
  return binary.byteLength > 0 ? binary : null;
}

async function editImage(key: string, model: string, prompt: string, images: { dataUrl: string }[]) {
  const form = new FormData();
  form.append("model", model);
  const refersBack = /\b(same|those|original|style|outfits?|robes?|cloaks?)\b/i.test(prompt);
  const freshScene = /\b(create|make|draw)\b/i.test(prompt) && refersBack;
  const line = freshScene ? REFERENCE_LINE : EDIT_LINE;
  const text = prompt.includes(line) ? prompt : `${prompt.trim()}\n\n${line}`;
  form.append("prompt", text.trim().slice(0, 12000));
  for (const [index, image] of images.slice(0, 5).entries()) {
    const bytes = editBytes(image.dataUrl);
    if (!bytes) return null;
    const jpeg = image.dataUrl.startsWith("data:image/jpeg");
    form.append("image[]", new Blob([new Uint8Array(bytes)]), `source-${index + 1}.${jpeg ? "jpg" : "png"}`);
  }
  const response = await fetch("https://api.openai.com/v1/images/edits", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { data?: { b64_json?: string }[] };
  const encoded = body.data?.[0]?.b64_json;
  if (!encoded) return null;
  const dataUrl = `data:image/png;base64,${encoded}`;
  if (dataUrl.length > 8_000_000) return null;
  return { dataUrl, model };
}

const FILE_TYPES: Record<string, string> = {
  csv: "text/csv",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  html: "text/html",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  md: "text/markdown",
  pdf: "application/pdf",
  png: "image/png",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip",
};

function safeFilename(name: string) {
  const base = name.split(/[/\\]/).pop() ?? "download.bin";
  const clean = base.replace(/[^A-Za-z0-9._-]/g, "_").replace(/_+/g, "_").slice(0, 80);
  return clean.length > 0 && clean !== "." && clean !== ".." ? clean : "download.bin";
}

function dataUrlBytes(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  if (comma < 0 || dataUrl.length > 8_000_000) return null;
  const binary = Buffer.from(dataUrl.slice(comma + 1), "base64");
  if (binary.byteLength > 5_500_000) return null;
  return binary;
}

async function makeFile(key: string, model: string, instruction: string, prompt: string, attached: { filename: string; mimeType: string; dataUrl: string }[]) {
  let container: { type: "auto" } | string = { type: "auto" };
  if (attached.length > 0) {
    const created = await fetch("https://api.openai.com/v1/containers", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "teatime" }),
    });
    if (!created.ok) return null;
    const createdBody = (await created.json()) as { id?: string };
    if (!createdBody.id) return null;
    for (const file of attached.slice(0, 2)) {
      const bytes = dataUrlBytes(file.dataUrl);
      if (!bytes) return null;
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(bytes)]), safeFilename(file.filename));
      const uploaded = await fetch(`https://api.openai.com/v1/containers/${createdBody.id}/files`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}` },
        body: form,
      });
      if (!uploaded.ok) return null;
    }
    container = createdBody.id;
  }
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      instructions: [
        instruction,
        "Use the code interpreter to create the real file the teacher asked for.",
        "A Word document must be a .docx file, a spreadsheet an .xlsx file, and slides a .pptx file.",
        "Do not paste the document as chat text.",
        "After the file is ready, reply with one short sentence about what you created.",
      ].join(" "),
      input: prompt.slice(0, 100_000),
      tools: [{ type: "code_interpreter", container }],
      tool_choice: "required",
    }),
  });
  if (!response.ok) return null;
  const payload = (await response.json()) as unknown;
  const found = collectCitedFiles(payload);
  let cited = found.files;
  if (cited.length === 0) {
    for (const containerId of found.containerIds) cited = cited.concat(await listContainerFiles(key, containerId));
  }
  const unique = cited.filter(
    (file, index) => cited.findIndex((item) => item.containerId === file.containerId && item.fileId === file.fileId) === index,
  );
  if (unique.length === 0) return null;
  const files = [];
  for (const file of unique.slice(0, 2)) {
    const downloaded = await downloadContainerFile(key, file);
    if (!downloaded) return null;
    files.push(downloaded);
  }
  const note = cleanFileNote(found.note, files[0]?.filename ?? "file");
  return { model, note, files };
}

function gradeOutput(body: unknown) {
  const record = body && typeof body === "object" ? body : {};
  const usage = record.usage && typeof record.usage === "object" ? record.usage : {};
  const inputTokens = typeof usage.input_tokens === "number" ? usage.input_tokens : null;
  const outputTokens = typeof usage.output_tokens === "number" ? usage.output_tokens : null;
  let text = typeof record.output_text === "string" ? record.output_text.trim() : "";
  if (!text) {
    const parts = [];
    const output = Array.isArray(record.output) ? record.output : [];
    for (const item of output) {
      if (!item || typeof item !== "object" || !Array.isArray(item.content)) continue;
      for (const block of item.content) {
        if (block && typeof block === "object" && typeof block.text === "string") parts.push(block.text);
      }
    }
    text = parts.join("").trim();
  }
  return { text, inputTokens, outputTokens };
}

async function gradeUploaded(key, model, prompt, attached) {
  if (attached.length < 1 || attached.length > 2) return null;
  const created = await fetch("https://api.openai.com/v1/containers", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: "teatime" }),
  });
  if (!created.ok) return null;
  const createdBody = await created.json();
  if (!createdBody.id) return null;
  for (const file of attached) {
    const bytes = dataUrlBytes(file.dataUrl);
    if (!bytes || bytes.byteLength < 1) return null;
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(bytes)]), safeFilename(file.filename));
    const uploaded = await fetch(`https://api.openai.com/v1/containers/${createdBody.id}/files`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });
    if (!uploaded.ok) return null;
  }
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      instructions: [
        "Use the code interpreter to read the uploaded files.",
        `These files are already in the container: ${attached.map((file) => file.filename).join(", ")}. Use their exact bytes.`,
        "Do not create a new file.",
        "Return only the JSON object requested. Do not add any other text.",
      ].join(" "),
      input: prompt.slice(0, 100_000),
      tools: [{ type: "code_interpreter", container: createdBody.id }],
      tool_choice: "required",
    }),
  });
  if (!response.ok) return null;
  const graded = gradeOutput(await response.json());
  if (!graded.text || graded.text.length > 100_000) return null;
  return { text: graded.text, model, inputTokens: graded.inputTokens, outputTokens: graded.outputTokens };
}

async function readUploaded(
  key: string,
  model: string,
  prompt: string,
  attached: { filename: string; mimeType: string; dataUrl: string }[],
) {
  if (attached.length < 1 || attached.length > 5) return null;
  const created = await fetch("https://api.openai.com/v1/containers", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: "teatime" }),
  });
  if (!created.ok) return null;
  const createdBody = (await created.json()) as { id?: string };
  if (!createdBody.id) return null;
  for (const file of attached) {
    const bytes = dataUrlBytes(file.dataUrl);
    if (!bytes) return null;
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(bytes)]), safeFilename(file.filename));
    const uploaded = await fetch(`https://api.openai.com/v1/containers/${createdBody.id}/files`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });
    if (!uploaded.ok) return null;
  }
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      instructions: [
        "Use the code interpreter to read the uploaded files.",
        `These files are already in the container: ${attached.map((file) => file.filename).join(", ")}. Use their exact bytes.`,
        "Answer the teacher in this reply. Do not say that you will read the files later.",
        "Use only what is in the files and in the request. Do not invent facts that are not there.",
        "Do not create a new file.",
      ].join(" "),
      input: prompt.slice(0, 100_000),
      tools: [{ type: "code_interpreter", container: createdBody.id }],
      tool_choice: "required",
    }),
  });
  if (!response.ok) return null;
  const found = collectCitedFiles((await response.json()) as unknown);
  const text = found.note
    .replace(/\[[^\]]*\]\(sandbox:[^)]*\)/g, "")
    .replace(/sandbox:\S+/g, "")
    .replace(/sk-[A-Za-z0-9_-]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  return { text: text.slice(0, 12000) };
}

function cleanFileNote(note: string, filename: string) {
  const cleaned = note.replace(/\[[^\]]*\]\(sandbox:[^)]*\)/g, "").replace(/sandbox:\S+/g, "").replace(/\s+/g, " ").trim();
  if (cleaned.length < 12 || cleaned.includes("](") || /sk-[A-Za-z0-9_-]{8,}/.test(cleaned)) return `Created ${filename}.`;
  return cleaned.slice(0, 2000);
}

function collectCitedFiles(body: unknown) {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const notes: string[] = [];
  const files: { containerId: string; fileId: string; filename: string }[] = [];
  const containerIds: string[] = [];
  if (typeof record.output_text === "string") notes.push(record.output_text);
  const output = Array.isArray(record.output) ? record.output : [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.container_id === "string") containerIds.push(row.container_id);
    if (!Array.isArray(row.content)) continue;
    for (const block of row.content) {
      if (!block || typeof block !== "object") continue;
      const content = block as Record<string, unknown>;
      if (typeof content.text === "string") notes.push(content.text);
      if (!Array.isArray(content.annotations)) continue;
      for (const annotation of content.annotations) {
        if (!annotation || typeof annotation !== "object") continue;
        const mark = annotation as Record<string, unknown>;
        if (mark.type !== "container_file_citation") continue;
        if (typeof mark.container_id !== "string" || typeof mark.file_id !== "string") continue;
        files.push({
          containerId: mark.container_id,
          fileId: mark.file_id,
          filename: safeFilename(typeof mark.filename === "string" ? mark.filename : "download.bin"),
        });
      }
    }
  }
  return { note: notes.join("\n"), files, containerIds: [...new Set(containerIds)] };
}

async function listContainerFiles(key: string, containerId: string) {
  const response = await fetch(`https://api.openai.com/v1/containers/${containerId}/files`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!response.ok) return [];
  const body = (await response.json()) as { data?: { id?: string; path?: string; filename?: string }[] };
  return (body.data ?? []).flatMap((file) =>
    file.id
      ? [{ containerId, fileId: file.id, filename: safeFilename(file.filename || file.path || "download.bin") }]
      : [],
  );
}

async function downloadContainerFile(key: string, file: { containerId: string; fileId: string; filename: string }) {
  const response = await fetch(`https://api.openai.com/v1/containers/${file.containerId}/files/${file.fileId}/content`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!response.ok) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength < 1 || bytes.byteLength > 5_500_000) return null;
  const extension = file.filename.split(".").pop()?.toLowerCase() ?? "";
  const mimeType = FILE_TYPES[extension] ?? "application/octet-stream";
  const dataUrl = `data:${mimeType};base64,${bytes.toString("base64")}`;
  if (dataUrl.length > 8_000_000) return null;
  return { filename: file.filename, mimeType, dataUrl };
}

function readTeacherFiles(body: Record<string, unknown>) {
  if (!Array.isArray(body.files) || body.files.length < 1 || body.files.length > 5) return null;
  const files: { filename: string; mimeType: string; dataUrl: string }[] = [];
  for (const item of body.files) {
    if (!item || typeof item !== "object") return null;
    const record = item as Record<string, unknown>;
    if (typeof record.filename !== "string" || typeof record.mimeType !== "string" || typeof record.dataUrl !== "string") return null;
    if (!dataUrlBytes(record.dataUrl)) return null;
    files.push({ filename: safeFilename(record.filename), mimeType: record.mimeType.slice(0, 80), dataUrl: record.dataUrl });
  }
  return files;
}

function readAttached(body: Record<string, unknown>) {
  if (!Array.isArray(body.files)) return [];
  const files: { filename: string; mimeType: string; dataUrl: string }[] = [];
  for (const item of body.files) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (typeof record.filename !== "string" || typeof record.mimeType !== "string" || typeof record.dataUrl !== "string") continue;
    if (record.dataUrl.length > 8_000_000) return null;
    files.push({ filename: safeFilename(record.filename), mimeType: record.mimeType.slice(0, 80), dataUrl: record.dataUrl });
    if (files.length >= 2) break;
  }
  return files;
}

async function modelIds(key: string, base: string) {
  const response = await fetch(`${base}/models`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { data?: { id?: string }[] };
  return (body.data ?? []).flatMap((item) => (item.id ? [item.id] : []));
}

const server = createServer(async (request, response) => {
  if (request.url === "/health") {
    send(response, 200, { ok: true, role: "egress" });
    return;
  }
  if (!authorized(request)) {
    send(response, 401, { ok: false });
    return;
  }
  try {
    const body = request.method === "POST" ? await readJson(request) : {};
    if (request.url === "/seal" && request.method === "POST") {
      const key = typeof body.key === "string" ? body.key.trim() : "";
      const sealed = key ? seal(key) : null;
      if (!sealed) {
        send(response, 400, { ok: false });
        return;
      }
      send(response, 200, sealed);
      return;
    }
    if (request.url === "/check" && request.method === "POST") {
      const opened = typeof body.key === "string" ? body.key.trim() : "";
      const provider = String(body.provider ?? "");
      const target = providerCall(provider, opened);
      const ids = target ? await modelIds(target.key, target.base) : null;
      const model = target ? pickTextModel(ids ?? [], provider) : "";
      const result =
        target && model ? await complete(target.key, model, target.base, [{ role: "user", content: "Reply with only the word ready." }]) : null;
      send(response, 200, { ok: Boolean(result) });
      return;
    }
    if (request.url === "/voice/ticket" && request.method === "POST") {
      const ticket = issueVoiceTicket(body);
      if (!ticket) {
        send(response, 400, { ok: false });
        return;
      }
      send(response, 200, ticket);
      return;
    }
    if (request.url === "/models" && request.method === "POST") {
      const opened = open(String(body.ciphertext ?? ""), String(body.nonce ?? ""));
      const provider = String(body.provider ?? "openai");
      const target = opened ? providerCall(provider, opened) : null;
      const ids = target ? await modelIds(target.key, target.base) : null;
      if (ids?.length) {
        send(response, 200, { ids });
        return;
      }
      if (provider === "ollama" && target && ids) {
        send(response, 200, { ids: [OLLAMA_TEXT_MODEL] });
        return;
      }
      send(response, 502, { ok: false });
      return;
    }
    if (request.url === "/stream" && request.method === "POST") {
      const opened = open(String(body.ciphertext ?? ""), String(body.nonce ?? ""));
      const target = opened ? providerCall(String(body.provider ?? "openai"), opened) : null;
      const model = typeof body.model === "string" ? body.model : "";
      const prompt = typeof body.prompt === "string" ? body.prompt : "";
      const images = postedImages(body);
      const messages = images ? attachImages(readMessages(body, prompt), images) : null;
      if (!target || !model || !messages || messages.length === 0) {
        send(response, 400, { ok: false });
        return;
      }
      await streamComplete(target.key, model, target.base, messages, response);
      return;
    }
    if (request.url === "/complete" && request.method === "POST") {
      const opened = open(String(body.ciphertext ?? ""), String(body.nonce ?? ""));
      const target = opened ? providerCall(String(body.provider ?? "openai"), opened) : null;
      const model = typeof body.model === "string" ? body.model : "";
      const prompt = typeof body.prompt === "string" ? body.prompt : "";
      const images = postedImages(body);
      const messages = images ? attachImages(readMessages(body, prompt), images) : null;
      const schemaName = typeof body.schemaName === "string" ? body.schemaName.slice(0, 40) : "";
      const result =
        target && model && messages && messages.length > 0
          ? await complete(target.key, model, target.base, messages, schemaName, body.schema)
          : null;
      if (!result) {
        send(response, 502, { ok: false });
        return;
      }
      send(response, 200, result);
      return;
    }
    if (request.url === "/image" && request.method === "POST") {
      const key = open(String(body.ciphertext ?? ""), String(body.nonce ?? ""));
      const model = typeof body.model === "string" ? body.model.slice(0, 80) : "";
      const prompt = typeof body.prompt === "string" ? body.prompt : "";
      const images = postedImages(body);
      const result =
        images && images.length > 0
          ? key && model && prompt
            ? await editImage(key, model, prompt, images)
            : null
          : images && key && model && prompt
            ? await makeImage(key, model, prompt)
            : null;
      if (!result) {
        send(response, 502, { ok: false });
        return;
      }
      send(response, 200, result);
      return;
    }
    if (request.url === "/label" && request.method === "POST") {
      const key = open(String(body.ciphertext ?? ""), String(body.nonce ?? ""));
      const model = typeof body.model === "string" ? body.model.slice(0, 80) : "";
      const filename = typeof body.filename === "string" ? body.filename.slice(0, 80) : "file";
      const excerpt = typeof body.excerpt === "string" ? body.excerpt.slice(0, 4000) : "";
      const rule = "In one sentence, say what this document is for, in ordinary words. Do not include anyone's answers, a score, or a name.";
      if (!key || !model) {
        send(response, 200, { fileLabel: "" });
        return;
      }
      if (excerpt) {
        const result = await complete(key, model, "https://api.openai.com/v1", [
          { role: "system", content: rule },
          { role: "user", content: `Filename: ${filename}\n\n${excerpt}` },
        ], "file_label", { type: "object", additionalProperties: false, required: ["label"], properties: { label: { type: "string" } } });
        let fileLabel = "";
        if (result) {
          try {
            const parsed = JSON.parse(result.text) as { label?: string };
            fileLabel = (parsed.label ?? "").replace(/\s+/g, " ").trim().slice(0, 240);
          } catch {
            fileLabel = "";
          }
        }
        send(response, 200, { fileLabel });
        return;
      }
      const attached = readTeacherFiles({ files: [{ filename, mimeType: body.mimeType, dataUrl: body.dataUrl }] });
      const result = attached ? await readUploaded(key, model, rule, attached) : null;
      const fileLabel = (result?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 240);
      send(response, 200, { fileLabel });
      return;
    }
    if (request.url === "/choose" && request.method === "POST") {
      const key = open(String(body.ciphertext ?? ""), String(body.nonce ?? ""));
      const model = typeof body.model === "string" ? body.model.slice(0, 80) : "";
      const prompt = typeof body.prompt === "string" ? body.prompt.slice(0, 4000) : "";
      const files = Array.isArray(body.files)
        ? body.files.flatMap((item) => {
            if (!item || typeof item !== "object") return [];
            const row = item as { id?: unknown; filename?: unknown; label?: unknown };
            if (typeof row.id !== "string" || typeof row.filename !== "string") return [];
            return [{ id: row.id, filename: row.filename, label: typeof row.label === "string" ? row.label : "" }];
          })
        : [];
      const allowed = new Set(files.map((file) => file.id));
      const rule = [
        "Decide which earlier files this request still needs.",
        "The latest message already includes its own files. Do not return those.",
        "Use the teacher's words and each file's name and description. Teachers do not all use the same names for the same kind of document.",
        "Keep an earlier file only when this request still depends on it.",
        "Leave out earlier work that this request replaces, unless the teacher asks to use or compare it.",
        "Do not keep a file only because it was sent recently, or because its name is unfamiliar.",
        "Return only ids from the list you were given.",
      ].join(" ");
      const result =
        key && model && files.length
          ? await complete(
              key,
              model,
              "https://api.openai.com/v1",
              [
                { role: "system", content: rule },
                { role: "user", content: ["Earlier files only. The latest message is already included.", prompt, ...files.map((file) => `${file.id} | ${file.filename} | ${file.label || "No description."}`)].join("\n") },
              ],
              "file_choice",
              { type: "object", additionalProperties: false, required: ["ids"], properties: { ids: { type: "array", items: { type: "string" } } } },
            )
          : null;
      let ids: string[] = [];
      if (result) {
        try {
          const parsed = JSON.parse(result.text) as { ids?: string[] };
          ids = (parsed.ids ?? []).filter((id) => allowed.has(id));
        } catch {
          ids = [];
        }
      }
      send(response, 200, { ids });
      return;
    }
    if (request.url === "/grade" && request.method === "POST") {
      const key = open(String(body.ciphertext ?? ""), String(body.nonce ?? ""));
      const model = typeof body.model === "string" ? body.model.slice(0, 80) : "";
      const prompt = typeof body.prompt === "string" ? body.prompt : "";
      const attached = readTeacherFiles(body);
      const result = key && model && prompt && attached && attached.length <= 2 ? await gradeUploaded(key, model, prompt, attached) : null;
      if (!result) {
        send(response, 502, { ok: false });
        return;
      }
      send(response, 200, result);
      return;
    }
    if (request.url === "/read" && request.method === "POST") {
      const key = open(String(body.ciphertext ?? ""), String(body.nonce ?? ""));
      const model = typeof body.model === "string" ? body.model.slice(0, 80) : "";
      const prompt = typeof body.prompt === "string" && body.prompt.trim() ? body.prompt : "Use the attached files.";
      const attached = readTeacherFiles(body);
      const result = key && model && attached ? await readUploaded(key, model, prompt, attached) : null;
      if (!result) {
        send(response, 502, { ok: false });
        return;
      }
      send(response, 200, result);
      return;
    }
    if (request.url === "/file" && request.method === "POST") {
      const key = open(String(body.ciphertext ?? ""), String(body.nonce ?? ""));
      const model = typeof body.model === "string" ? body.model.slice(0, 80) : "";
      const instruction = typeof body.instruction === "string" ? body.instruction.slice(0, 12000) : "";
      const prompt = typeof body.prompt === "string" ? body.prompt : "";
      const attached = readAttached(body);
      const result = key && model && prompt && attached ? await makeFile(key, model, instruction, prompt, attached) : null;
      if (!result) {
        send(response, 502, { ok: false });
        return;
      }
      send(response, 200, result);
      return;
    }
    send(response, 404, { ok: false });
  } catch {
    if (response.headersSent) {
      response.end();
      return;
    }
    send(response, 400, { ok: false });
  }
});

attachVoice(server, open);

server.listen(port, bindHost, () => {
  console.log(`egress listening on ${bindHost}:${port}`);
});
