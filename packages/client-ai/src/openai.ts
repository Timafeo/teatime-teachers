import { capability, modelHas, modelsWith, ollamaModelId } from "./capabilities";
import { openAiPowerLevel, powerLevels, type PowerLevel } from "./power-level";

export type ModelListResult =
  | { ok: true; ids: string[] }
  | { ok: false; message: string };

export function usefulChatModels(ids: string[]) {
  return modelsWith(ids, [capability.textGeneration, capability.chatHistory]).sort((left, right) =>
    left.localeCompare(right),
  );
}

export function preferredChatModel(ids: string[]) {
  return ids.find((id) => id === "gpt-4o-mini") ?? ids.find((id) => id.includes("mini")) ?? ids[0] ?? "";
}

export function usefulImageModels(ids: string[]) {
  return modelsWith(ids, [capability.imageGeneration]).sort((left, right) => left.localeCompare(right));
}

export function preferredImageModel(ids: string[]) {
  return ids.find((id) => id === "gpt-image-1-mini") ?? ids.find((id) => id.includes("mini")) ?? ids[0] ?? "";
}

const OPENAI_BASE = "https://api.openai.com/v1";

function providerEndpoint(baseUrl: string | undefined, path: string) {
  return `${(baseUrl || OPENAI_BASE).replace(/\/$/, "")}${path}`;
}

export async function listOpenAiModels(apiKey: string, baseUrl?: string): Promise<ModelListResult> {
  try {
    const response = await fetch(providerEndpoint(baseUrl, "/models"), {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!response.ok) {
      return { ok: false, message: `The provider refused this key (${response.status}).` };
    }
    const body = (await response.json()) as { data?: { id?: string }[] };
    const ids = (body.data ?? []).map((item) => item.id).filter((id): id is string => Boolean(id));
    ids.sort();
    return { ok: true, ids };
  } catch {
    return { ok: false, message: "The browser could not reach the provider." };
  }
}

export type ChatContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export type ChatTurn = {
  role: "system" | "user" | "assistant";
  content: string | ChatContentPart[];
};

export async function streamOpenAiChat(options: {
  apiKey: string;
  model: string;
  prompt?: string;
  messages?: ChatTurn[];
  baseUrl?: string;
  includeUsage?: boolean;
  onDelta: (text: string) => void;
}) {
  const messages = options.messages ?? [{ role: "user" as const, content: options.prompt ?? "" }];
  const response = await fetch(providerEndpoint(options.baseUrl, "/chat/completions"), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: options.model,
      stream: true,
      messages,
      ...(options.includeUsage && options.model !== ollamaModelId ? { stream_options: { include_usage: true } } : {}),
    }),
  });

  if (!response.ok || !response.body) {
    let detail = "";
    try {
      detail = await response.text();
    } catch {
      detail = "";
    }
    throw new Error(detail || `OpenAI returned ${response.status}.`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let usage: { inputTokens: number | null; outputTokens: number | null } | null = null;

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
      if (data === "[DONE]") return usage;
      let payload: {
        choices?: { delta?: { content?: unknown }; message?: { content?: unknown } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      try {
        payload = JSON.parse(data) as typeof payload;
      } catch {
        continue;
      }
      if (payload.usage) {
        usage = {
          inputTokens: typeof payload.usage.prompt_tokens === "number" ? payload.usage.prompt_tokens : null,
          outputTokens: typeof payload.usage.completion_tokens === "number" ? payload.usage.completion_tokens : null,
        };
      }
      const delta = chunkText(payload.choices?.[0]);
      if (delta) options.onDelta(delta);
    }
  }
  const leftover = buffer.trim();
  if (leftover.startsWith("data:")) {
    const data = leftover.slice(5).trim();
    if (data && data !== "[DONE]") {
      try {
        const payload = JSON.parse(data) as { choices?: { delta?: { content?: unknown }; message?: { content?: unknown } }[] };
        const text = chunkText(payload.choices?.[0]);
        if (text) options.onDelta(text);
      } catch {
        return usage;
      }
    }
  } else if (leftover.startsWith("{")) {
    try {
      const payload = JSON.parse(leftover) as { choices?: { message?: { content?: unknown } }[] };
      const text = chunkText(payload.choices?.[0]);
      if (text) options.onDelta(text);
    } catch {
      return usage;
    }
  }
  return usage;
}

function chunkText(choice: { delta?: { content?: unknown }; message?: { content?: unknown } } | undefined) {
  const content = choice?.delta && "content" in choice.delta ? choice.delta.content : choice?.message?.content;
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
      return "";
    })
    .join("");
}

export async function completeOpenAiStructured(options: {
  apiKey: string;
  model: string;
  messages: ChatTurn[];
  schemaName: string;
  schema: object;
  baseUrl?: string;
}) {
  const local = options.model === ollamaModelId;
  const messages = local
    ? options.messages.map((message, index) =>
        index === 0 && message.role === "system" && typeof message.content === "string"
          ? { ...message, content: `${message.content}\n\nReply with one JSON object and no other text.` }
          : message,
      )
    : options.messages;
  const response = await fetch(providerEndpoint(options.baseUrl, "/chat/completions"), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: options.model,
      stream: false,
      messages,
      ...(local
        ? {}
        : {
            response_format: {
              type: "json_schema",
              json_schema: {
                name: options.schemaName,
                strict: true,
                schema: options.schema,
              },
            },
          }),
    }),
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = await response.text();
    } catch {
      detail = "";
    }
    throw new Error(shortOpenAiError(response.status, detail));
  }
  const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const content = body.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new Error("The decision came back empty.");
  return content;
}

function shortOpenAiError(status: number, detail: string) {
  const cleaned = detail.replace(/sk-[A-Za-z0-9_-]+/g, "sk-[redacted]").slice(0, 240);
  return cleaned || `OpenAI returned ${status}.`;
}

const EDIT_LINE =
  "The supplied pictures are the pictures to change. Nothing the teacher did not ask to change should be replaced.";
const REFERENCE_LINE =
  "The supplied pictures are the references, including the original. Use their style, clothing, and setting. Follow the teacher's words for what is new.";

export function preferEditModel(ids: string[], selected: PowerLevel) {
  const editable = ids.filter((id) => id.toLowerCase().includes("gpt-image"));
  const allowed = powerLevels.slice(powerLevels.indexOf(selected));
  const rank = (id: string) => {
    const name = id.toLowerCase();
    if (name.includes("sunburst")) return 0;
    if (name.includes("gpt-image-2")) return 1;
    if (!name.includes("mini")) return 2;
    return 3;
  };
  for (const level of allowed) {
    const matches = editable.filter((id) => openAiPowerLevel(id) === level).sort((left, right) => rank(left) - rank(right) || left.localeCompare(right));
    if (matches[0]) return matches[0];
  }
  return "";
}

export function editPrompt(words: string) {
  const text = words.trim();
  const refersBack = /\b(same|those|original|style|outfits?|robes?|cloaks?)\b/i.test(text);
  const freshScene = /\b(create|make|draw)\b/i.test(text) && refersBack;
  const line = freshScene ? REFERENCE_LINE : EDIT_LINE;
  const combined = text.includes(line) ? text : `${text}\n\n${line}`;
  return combined.trim().slice(0, 12000);
}

function imageBytes(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  if (comma < 0 || dataUrl.length > 8_000_000) throw new Error("The picture could not be changed.");
  if (!dataUrl.startsWith("data:image/png") && !dataUrl.startsWith("data:image/jpeg")) {
    throw new Error("The picture could not be changed.");
  }
  const binary = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function editOpenAiImage(options: {
  apiKey: string;
  model: string;
  prompt: string;
  images: { mimeType: string; dataUrl: string }[];
}) {
  const images = options.images.slice(0, 5);
  if (!options.model || images.length === 0) throw new Error("The picture could not be changed.");
  const form = new FormData();
  form.append("model", options.model);
  form.append("prompt", editPrompt(options.prompt));
  images.forEach((image, index) => {
    const bytes = imageBytes(image.dataUrl);
    const jpeg = image.dataUrl.startsWith("data:image/jpeg") || image.mimeType === "image/jpeg";
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    form.append("image[]", new Blob([buffer], { type: jpeg ? "image/jpeg" : "image/png" }), `source-${index + 1}.${jpeg ? "jpg" : "png"}`);
  });
  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${options.apiKey}` },
      body: form,
    });
  } catch {
    throw new Error("The picture could not be changed.");
  }
  if (!response.ok) throw new Error("The picture could not be changed.");
  const body = (await response.json()) as { data?: { b64_json?: string }[] };
  const encoded = body.data?.[0]?.b64_json;
  const dataUrl = encoded ? `data:image/png;base64,${encoded}` : "";
  if (!dataUrl.startsWith("data:image/png") || dataUrl.length > 8_000_000) throw new Error("The picture could not be changed.");
  return dataUrl;
}

export async function seeOpenAiPictures(options: {
  apiKey: string;
  model: string;
  prompt: string;
  images: { dataUrl: string }[];
  baseUrl?: string;
  promptLimit?: number;
}) {
  const images = options.images
    .slice(0, 5)
    .filter((image) => image.dataUrl.length <= 8_000_000 && (image.dataUrl.startsWith("data:image/png") || image.dataUrl.startsWith("data:image/jpeg")));
  if (!options.model || images.length === 0) throw new Error("The reply could not be written.");
  const response = await fetch(providerEndpoint(options.baseUrl, "/chat/completions"), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: options.model,
      stream: false,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: options.prompt.slice(0, options.promptLimit ?? 12000) },
            ...images.map((image) => ({ type: "image_url", image_url: { url: image.dataUrl } })),
          ],
        },
      ],
    }),
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = await response.text();
    } catch {
      detail = "";
    }
    throw new Error(shortOpenAiError(response.status, detail));
  }
  const body = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
  const text = chunkText({ message: body.choices?.[0]?.message }).trim();
  if (!text) throw new Error("The reply could not be written.");
  return text;
}

export async function generateOpenAiImage(options: { apiKey: string; model: string; prompt: string }) {
  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: options.model,
      prompt: options.prompt,
      n: 1,
      size: "1024x1024",
    }),
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = await response.text();
    } catch {
      detail = "";
    }
    throw new Error(shortOpenAiError(response.status, detail));
  }
  const body = (await response.json()) as { data?: { b64_json?: string }[] };
  const encoded = body.data?.[0]?.b64_json;
  if (!encoded) throw new Error("OpenAI did not return a picture.");
  return `data:image/png;base64,${encoded}`;
}

export type GeneratedFile = {
  filename: string;
  mimeType: string;
  dataUrl: string;
};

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

type CitedFile = {
  containerId: string;
  fileId: string;
  filename: string;
};

export type ContainerFile = {
  filename: string;
  mimeType: string;
  dataUrl: string;
};

function dataUrlBytes(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  if (comma < 0 || dataUrl.length > 8_000_000) throw new Error("That file is too large to send.");
  const binary = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  if (bytes.byteLength > 5_500_000) throw new Error("That file is too large to send.");
  return bytes;
}

async function createFileContainer(apiKey: string, files: ContainerFile[]) {
  const created = await fetch("https://api.openai.com/v1/containers", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name: "teatime" }),
  });
  if (!created.ok) {
    let detail = "";
    try {
      detail = await created.text();
    } catch {
      detail = "";
    }
    throw new Error(shortOpenAiError(created.status, detail));
  }
  const container = (await created.json()) as { id?: string };
  if (!container.id) throw new Error("The earlier file could not be sent.");
  for (const file of files) {
    const bytes = dataUrlBytes(file.dataUrl);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const form = new FormData();
    form.append("file", new Blob([buffer], { type: file.mimeType }), file.filename);
    const uploaded = await fetch(`https://api.openai.com/v1/containers/${container.id}/files`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
    if (!uploaded.ok) {
      let detail = "";
      try {
        detail = await uploaded.text();
      } catch {
        detail = "";
      }
      throw new Error(shortOpenAiError(uploaded.status, detail));
    }
  }
  return container.id;
}

export async function generateOpenAiFile(options: {
  apiKey: string;
  model: string;
  instructions: string;
  prompt: string;
  files?: ContainerFile[];
}): Promise<{ note: string; files: GeneratedFile[] }> {
  if (!modelHas(options.model, capability.fileGeneration)) {
    throw new Error("This model cannot create a file.");
  }
  const attached = options.files ?? [];
  const container = attached.length > 0 ? await createFileContainer(options.apiKey, attached) : { type: "auto" as const };
  const useUploaded = attached.length
    ? `These files are already in the container: ${attached.map((file) => file.filename).join(", ")}. Use their exact bytes. Do not draw or generate a replacement picture.`
    : "";

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: options.model,
      instructions: [
        options.instructions,
        "Use the code interpreter to create the real file the teacher asked for.",
        "A Word document must be a .docx file, a spreadsheet an .xlsx file, and slides a .pptx file.",
        "Do not paste the document as chat text.",
        "After the file is ready, reply with one short sentence about what you created.",
        useUploaded,
      ]
        .filter(Boolean)
        .join(" "),
      input: options.prompt,
      tools: [{ type: "code_interpreter", container }],
      tool_choice: "required",
    }),
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = await response.text();
    } catch {
      detail = "";
    }
    throw new Error(shortOpenAiError(response.status, detail));
  }

  const body = (await response.json()) as unknown;
  const found = collectCitedFiles(body);
  let cited = found.files;
  if (cited.length === 0) {
    for (const containerId of found.containerIds) {
      cited = cited.concat(await listContainerFiles(options.apiKey, containerId));
    }
  }
  const unique = cited.filter(
    (file, index) => cited.findIndex((item) => item.containerId === file.containerId && item.fileId === file.fileId) === index,
  );
  if (unique.length === 0) {
    throw new Error("The model did not create a file. Ask again and name the kind of file, such as a Word document.");
  }

  const files: GeneratedFile[] = [];
  for (const file of unique.slice(0, 2)) {
    files.push(await downloadContainerFile(options.apiKey, file));
  }
  return { note: cleanFileNote(found.note, files[0].filename), files };
}

const FILE_LABEL_RULE =
  "In one sentence, say what this document is for, in ordinary words. Do not include anyone's answers, a score, or a name.";

const FILE_CHOICE_RULE = [
  "Decide which earlier files this request still needs.",
  "The latest message already includes its own files. Do not return those.",
  "Use the teacher's words and each file's name and description. Teachers do not all use the same names for the same kind of document.",
  "Keep an earlier file only when this request still depends on it.",
  "Leave out earlier work that this request replaces, unless the teacher asks to use or compare it.",
  "Do not keep a file only because it was sent recently, or because its name is unfamiliar.",
  "Return only ids from the list you were given.",
].join(" ");

export function clipFileLabel(value: string) {
  const clean = value.replace(/\s+/g, " ").trim();
  const sentence = clean.split(/(?<=[.!?])\s/)[0] || clean;
  return sentence.slice(0, 240);
}

export async function labelOpenAiFile(options: {
  apiKey: string;
  model: string;
  filename: string;
  excerpt?: string;
  mimeType?: string;
  dataUrl?: string;
}): Promise<string> {
  try {
    if (options.excerpt?.trim()) {
      const raw = await completeOpenAiStructured({
        apiKey: options.apiKey,
        model: options.model,
        messages: [
          { role: "system", content: FILE_LABEL_RULE },
          { role: "user", content: `Filename: ${options.filename}\n\n${options.excerpt.slice(0, 4000)}` },
        ],
        schemaName: "file_label",
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["label"],
          properties: { label: { type: "string" } },
        },
      });
      const parsed = JSON.parse(raw) as { label?: string };
      return clipFileLabel(parsed.label ?? "");
    }
    if (!options.dataUrl || !options.mimeType) return "";
    const text = await readOpenAiFiles({
      apiKey: options.apiKey,
      model: options.model,
      prompt: FILE_LABEL_RULE,
      files: [{ filename: options.filename, mimeType: options.mimeType, dataUrl: options.dataUrl }],
    });
    return clipFileLabel(text);
  } catch {
    return "";
  }
}

export async function chooseOpenAiFiles(options: {
  apiKey: string;
  model: string;
  prompt: string;
  files: { id: string; filename: string; label: string }[];
  baseUrl?: string;
}): Promise<string[]> {
  if (options.files.length === 0) return [];
  const allowed = new Set(options.files.map((file) => file.id));
  try {
    const raw = await completeOpenAiStructured({
      apiKey: options.apiKey,
      baseUrl: options.baseUrl,
      model: options.model,
      messages: [
        { role: "system", content: FILE_CHOICE_RULE },
        {
          role: "user",
          content: [
            "Earlier files only. The latest message is already included.",
            options.prompt.slice(0, 4000),
            ...options.files.map((file) => `${file.id} | ${file.filename} | ${file.label || "No description."}`),
          ].join("\n"),
        },
      ],
      schemaName: "file_choice",
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["ids"],
        properties: { ids: { type: "array", items: { type: "string" } } },
      },
    });
    const parsed = JSON.parse(raw) as { ids?: string[] };
    return (parsed.ids ?? []).filter((id) => allowed.has(id));
  } catch {
    return [];
  }
}

export type GradedPapers = {
  text: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
};

function gradeOutput(body: unknown) {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const usage = record.usage && typeof record.usage === "object" ? (record.usage as Record<string, unknown>) : {};
  const inputTokens = typeof usage.input_tokens === "number" ? usage.input_tokens : null;
  const outputTokens = typeof usage.output_tokens === "number" ? usage.output_tokens : null;
  let text = typeof record.output_text === "string" ? record.output_text.trim() : "";
  if (!text) {
    const parts: string[] = [];
    const output = Array.isArray(record.output) ? record.output : [];
    for (const item of output) {
      if (!item || typeof item !== "object" || !Array.isArray((item as { content?: unknown }).content)) continue;
      for (const block of (item as { content: unknown[] }).content) {
        if (block && typeof block === "object" && typeof (block as { text?: unknown }).text === "string") {
          parts.push((block as { text: string }).text);
        }
      }
    }
    text = parts.join("").trim();
  }
  return { text, inputTokens, outputTokens };
}

export async function gradeOpenAiPapers(options: {
  apiKey: string;
  model: string;
  prompt: string;
  files: ContainerFile[];
}): Promise<GradedPapers> {
  if (!modelHas(options.model, capability.fileGeneration)) throw new Error("This model cannot read a file.");
  const attached = options.files.slice(0, 2);
  if (attached.length < 1) throw new Error("The file could not be read.");
  const container = await createFileContainer(options.apiKey, attached);
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${options.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: options.model,
      instructions: [
        "Use the code interpreter to read the uploaded files.",
        `These files are already in the container: ${attached.map((file) => file.filename).join(", ")}. Use their exact bytes.`,
        "Do not create a new file.",
        "Return the requested JSON. Do not wrap it in a markdown code block.",
      ].join(" "),
      input: options.prompt.slice(0, 100_000),
      tools: [{ type: "code_interpreter", container }],
      tool_choice: "required",
    }),
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = await response.text();
    } catch {
      detail = "";
    }
    throw new Error(shortOpenAiError(response.status, detail));
  }
  const graded = gradeOutput((await response.json()) as unknown);
  if (!graded.text || graded.text.length > 100_000) throw new Error("The file could not be read.");
  return { text: graded.text, model: options.model, inputTokens: graded.inputTokens, outputTokens: graded.outputTokens };
}

export async function readOpenAiFiles(options: {
  apiKey: string;
  model: string;
  prompt: string;
  files: ContainerFile[];
}): Promise<string> {
  if (!modelHas(options.model, capability.fileGeneration)) {
    throw new Error("This model cannot read a file.");
  }
  const attached = options.files.slice(0, 5);
  if (attached.length < 1) throw new Error("The file could not be read.");
  const container = await createFileContainer(options.apiKey, attached);
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: options.model,
      instructions: [
        "Use the code interpreter to read the uploaded files.",
        `These files are already in the container: ${attached.map((file) => file.filename).join(", ")}. Use their exact bytes.`,
        "Answer the teacher in this reply. Do not say that you will read the files later.",
        "Use only what is in the files and in the request. Do not invent facts that are not there.",
        "Do not create a new file.",
      ].join(" "),
      input: options.prompt,
      tools: [{ type: "code_interpreter", container }],
      tool_choice: "required",
    }),
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = await response.text();
    } catch {
      detail = "";
    }
    throw new Error(shortOpenAiError(response.status, detail));
  }
  const found = collectCitedFiles((await response.json()) as unknown);
  const text = found.note
    .replace(/\[[^\]]*\]\(sandbox:[^)]*\)/g, "")
    .replace(/sandbox:\S+/g, "")
    .replace(/sk-[A-Za-z0-9_-]+/g, "")
    .trim();
  if (!text) throw new Error("The file could not be read.");
  return text.slice(0, 12000);
}

function cleanFileNote(note: string, filename: string) {
  const cleaned = note
    .replace(/\[[^\]]*\]\(sandbox:[^)]*\)/g, "")
    .replace(/sandbox:\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length < 12 || cleaned.includes("](")) return `Created ${filename}.`;
  return cleaned.slice(0, 2000);
}

function collectCitedFiles(body: unknown) {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const notes: string[] = [];
  const files: CitedFile[] = [];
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

async function listContainerFiles(apiKey: string, containerId: string): Promise<CitedFile[]> {
  const response = await fetch(`https://api.openai.com/v1/containers/${containerId}/files`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!response.ok) return [];
  const body = (await response.json()) as { data?: { id?: string; path?: string; filename?: string }[] };
  return (body.data ?? []).flatMap((file) => {
    if (!file.id) return [];
    return [
      {
        containerId,
        fileId: file.id,
        filename: safeFilename(file.filename || file.path || "download.bin"),
      },
    ];
  });
}

async function downloadContainerFile(apiKey: string, file: CitedFile): Promise<GeneratedFile> {
  const response = await fetch(
    `https://api.openai.com/v1/containers/${file.containerId}/files/${file.fileId}/content`,
    { headers: { Authorization: `Bearer ${apiKey}` } },
  );
  if (!response.ok) throw new Error("The file was created, but it could not be downloaded.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength < 1) throw new Error("The file was created, but it was empty.");
  if (bytes.byteLength > 5_500_000) throw new Error("That file is too large to keep in this chat.");
  const extension = file.filename.split(".").pop()?.toLowerCase() ?? "";
  const mimeType = FILE_TYPES[extension] ?? "application/octet-stream";
  return { filename: file.filename, mimeType, dataUrl: bytesToDataUrl(bytes, mimeType) };
}

function safeFilename(name: string) {
  const base = name.split(/[/\\]/).pop() ?? "download.bin";
  const clean = base.replace(/[^A-Za-z0-9._-]/g, "_").replace(/_+/g, "_").slice(0, 80);
  return clean.length > 0 && clean !== "." && clean !== ".." ? clean : "download.bin";
}

function bytesToDataUrl(bytes: Uint8Array, mimeType: string) {
  const chunks: string[] = [];
  const size = 0x8000;
  for (let index = 0; index < bytes.length; index += size) {
    chunks.push(String.fromCharCode(...bytes.subarray(index, index + size)));
  }
  return `data:${mimeType};base64,${btoa(chunks.join(""))}`;
}
