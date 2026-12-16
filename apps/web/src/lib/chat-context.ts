import type { ChatContentPart, ChatTurn } from "@teatime/client-ai";
import { readOfficeText } from "./read-office";

export type ContextPart = {
  kind: string;
  text: string;
  filename: string | null;
};

export type ContextMessage = {
  authorType: string;
  parts: ContextPart[];
};

const TEXT_CAP = 12_000;
const FILE_CAP = 4_000;
const DATA_CAP = 1_500_000;

function clip(text: string, max: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max)}…`;
}

function bytesFromDataUrl(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  if (comma < 0 || dataUrl.length > DATA_CAP) return null;
  try {
    const binary = atob(dataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

async function fileExcerpt(part: ContextPart) {
  const name = part.filename || "file";
  const lower = name.toLowerCase();
  try {
    if (lower.endsWith(".docx") || lower.endsWith(".pptx") || lower.endsWith(".xlsx")) {
      const reading = await readOfficeText(part.text, name);
      const body = reading.replace(/^Document:[^\n]*\n+/, "").trim();
      return body ? `File ${name}:\n${clip(body, FILE_CAP)}` : `File from this turn: ${name}.`;
    }
    const bytes = bytesFromDataUrl(part.text);
    if (!bytes) return `File from this turn: ${name}.`;
    if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".markdown") || lower.endsWith(".csv") || part.text.startsWith("data:text/")) {
      return `File ${name}:\n${clip(new TextDecoder().decode(bytes), FILE_CAP)}`;
    }
  } catch {
    return `File from this turn: ${name}.`;
  }
  return `File from this turn: ${name}.`;
}

async function messageContent(message: ContextMessage, images: boolean): Promise<string | ChatContentPart[]> {
  const blocks: ChatContentPart[] = [];
  for (const part of message.parts) {
    if (part.kind === "image" && part.text.startsWith("data:image/")) {
      const label = part.filename ? `Picture: ${part.filename}` : "Picture from this turn.";
      blocks.push({ type: "text", text: label });
      if (images) blocks.push({ type: "image_url", image_url: { url: part.text } });
      continue;
    }
    if (part.text.startsWith("data:")) {
      blocks.push({ type: "text", text: await fileExcerpt(part) });
      continue;
    }
    if (part.text.startsWith("Document: ")) {
      const reading = part.text.length > 100_000 ? `${part.text.slice(0, 100_000)}\n\nThe rest of the document was left out.` : part.text;
      if (reading.trim()) blocks.push({ type: "text", text: reading });
      continue;
    }
    const text = clip(part.text, TEXT_CAP);
    if (text) blocks.push({ type: "text", text });
  }
  if (!images || blocks.every((block) => block.type === "text")) {
    return blocks.map((block) => (block.type === "text" ? block.text : "")).filter(Boolean).join("\n\n");
  }
  return blocks;
}

function spoken(message: ContextMessage | undefined) {
  if (!message) return "";
  return clip(
    message.parts
      .map((part) => {
        if (!part.text.startsWith("data:")) return part.text;
        if (part.filename) return `File: ${part.filename}`;
        return part.kind === "image" ? "Picture." : "";
      })
      .filter(Boolean)
      .join("\n"),
    800,
  );
}

export function routingBrief(messages: ContextMessage[], prompt: string) {
  let pictures = 0;
  const files: string[] = [];
  for (const message of messages) {
    for (const part of message.parts) {
      if (part.kind === "image" || part.text.startsWith("data:image/")) pictures += 1;
      else if (part.filename && !files.includes(part.filename)) files.push(part.filename);
    }
  }
  const pictureLine =
    pictures === 0 ? "This chat has no picture yet." : `This chat already has ${pictures} picture${pictures === 1 ? "" : "s"}.`;
  const fileLine = files.length === 0 ? "This chat has no file yet." : `Files already in this chat: ${files.slice(-5).join(", ")}.`;
  const attached = messages.some(
    (message) => message.authorType !== "assistant" && message.parts.some((part) => part.filename && part.text.startsWith("data:")),
  );
  const contextLine = attached
    ? "Files the teacher attached are context. They are not a request to create a picture or a file unless the latest message asks for one."
    : "";
  let assistantAt = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].authorType === "assistant") {
      assistantAt = index;
      break;
    }
  }
  let asked = "";
  for (let index = assistantAt - 1; index >= 0; index -= 1) {
    if (messages[index].authorType !== "assistant") {
      asked = spoken(messages[index]);
      break;
    }
  }
  const said = spoken(messages[assistantAt]);
  const offer = [asked ? `The teacher previously said:\n${asked}` : "", said ? `The assistant just said:\n${said}` : ""]
    .filter(Boolean)
    .join("\n\n");
  return `${pictureLine} ${fileLine}${contextLine ? `\n${contextLine}` : ""}\n\n${offer ? `${offer}\n\n` : ""}Latest message:\n${prompt}`;
}

export async function conversationTurns(instructions: string, messages: ContextMessage[], images = false): Promise<ChatTurn[]> {
  const turns: ChatTurn[] = [
    {
      role: "system",
      content: `${instructions}\n\nThe messages after this are this conversation. Use them when you answer, including earlier requests, replies, pictures, and files.`,
    },
  ];
  for (const message of messages) {
    const content = await messageContent(message, images);
    if (typeof content === "string" ? !content.trim() : content.length === 0) continue;
    turns.push({ role: message.authorType === "assistant" ? "assistant" : "user", content });
  }
  return turns;
}

export type ContextFile = {
  filename: string;
  mimeType: string;
  dataUrl: string;
};

const UPLOAD_CHARS = 8_000_000;

function mimeOf(dataUrl: string) {
  return /^data:([^;,]+)/.exec(dataUrl)?.[1] || "application/octet-stream";
}

function safeUploadName(name: string) {
  const base = name.split(/[/\\]/).pop() ?? "";
  const clean = base.replace(/[^A-Za-z0-9._-]/g, "_").replace(/_+/g, "_").slice(0, 80);
  return clean.length > 0 && clean !== "." && clean !== ".." ? clean : "";
}

function extensionFor(mime: string) {
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/gif") return "gif";
  if (mime === "image/webp") return "webp";
  if (mime === "image/png") return "png";
  return "bin";
}

export function latestTeacherFiles(
  messages: { authorType: string; parts: { kind: string; text: string; filename: string | null; mimeType?: string | null }[] }[],
): ContextFile[] {
  const found: ContextFile[] = [];
  const used = new Set<string>();
  const claim = (wanted: string) => {
    let name = wanted;
    let extra = 2;
    while (used.has(name.toLowerCase())) {
      const dot = wanted.lastIndexOf(".");
      name = dot > 0 ? `${wanted.slice(0, dot)}-${extra}${wanted.slice(dot)}` : `${wanted}-${extra}`;
      extra += 1;
    }
    used.add(name.toLowerCase());
    return name;
  };
  for (const message of messages) {
    if (message.authorType === "assistant") continue;
    for (const part of message.parts) {
      if (!part.filename || !part.text.startsWith("data:") || part.text.length > UPLOAD_CHARS) continue;
      const mime = part.mimeType || mimeOf(part.text);
      found.push({ filename: claim(safeUploadName(part.filename) || part.filename), mimeType: mime, dataUrl: part.text });
    }
  }
  return found.slice(-5);
}

export async function readableFileText(filename: string, dataUrl: string) {
  const text = await fileExcerpt({ kind: "text", text: dataUrl, filename });
  if (!text || text.startsWith("File from this turn:")) return "";
  return text.replace(/^File [^:]+:\n/, "").trim();
}

export type FileCandidate = {
  id: string;
  filename: string;
  label: string;
};

type SelectablePart = {
  id?: string;
  kind: string;
  text: string;
  filename: string | null;
  mimeType?: string | null;
  fileLabel?: string | null;
};

type SelectableMessage = {
  authorType: string;
  parts: SelectablePart[];
};

function teacherFile(part: SelectablePart): ContextFile | null {
  if (!part.filename || !part.text.startsWith("data:") || part.text.length > UPLOAD_CHARS) return null;
  return { filename: part.filename, mimeType: part.mimeType || mimeOf(part.text), dataUrl: part.text };
}

export function latestMessageFiles(messages: SelectableMessage[]): ContextFile[] {
  const latestUser = [...messages].reverse().find((message) => message.authorType !== "assistant");
  return (latestUser?.parts.map(teacherFile).filter((item): item is ContextFile => Boolean(item)) ?? []).slice(0, 5);
}

export function earlierFileCandidates(messages: SelectableMessage[]): FileCandidate[] {
  if (latestMessageFiles(messages).length >= 5) return [];
  const latestUser = [...messages].reverse().find((message) => message.authorType !== "assistant");
  const found: FileCandidate[] = [];
  for (const message of messages) {
    if (message === latestUser || message.authorType === "assistant") continue;
    for (const part of message.parts) {
      const file = teacherFile(part);
      if (!file || !part.id) continue;
      found.push({ id: part.id, filename: file.filename, label: part.fileLabel?.trim() ?? "" });
    }
  }
  return found;
}

export function filesForRead(messages: SelectableMessage[], earlierIds: string[]): ContextFile[] {
  const latest = latestMessageFiles(messages);
  const room = 5 - latest.length;
  if (room <= 0) return latest;
  const wanted = new Set(earlierIds);
  const seen = new Set(latest.map((file) => file.dataUrl));
  const earlier: ContextFile[] = [];
  for (const message of messages) {
    if (message.authorType === "assistant") continue;
    for (const part of message.parts) {
      if (!part.id || !wanted.has(part.id)) continue;
      const file = teacherFile(part);
      if (!file || seen.has(file.dataUrl)) continue;
      seen.add(file.dataUrl);
      earlier.push(file);
    }
  }
  return [...latest, ...earlier].slice(0, 5);
}

export function conversationTranscript(messages: ContextMessage[], includedFiles?: string[]) {
  const allowed = includedFiles ? new Set(includedFiles.map((name) => name.toLowerCase())) : null;
  const lines: string[] = [];
  for (const message of messages) {
    const bits: string[] = [];
    for (const part of message.parts) {
      if (part.text.startsWith("data:")) {
        if (allowed && part.filename && !allowed.has(part.filename.toLowerCase())) continue;
        if (part.filename) bits.push(`File: ${part.filename}`);
        else if (part.kind === "image") bits.push("Picture.");
        continue;
      }
      const text = clip(part.text, TEXT_CAP);
      if (text) bits.push(text);
    }
    const text = bits.join("\n");
    if (!text.trim()) continue;
    lines.push(`${message.authorType === "assistant" ? "assistant" : "user"}: ${text}`);
  }
  const joined = lines.join("\n\n");
  if (joined.length <= 12_000) return joined;
  return `Earlier conversation was shortened.\n\n${joined.slice(-12_000)}`;
}

export function conversationFiles(messages: ContextMessage[]): ContextFile[] {
  const images: ContextFile[] = [];
  const others: ContextFile[] = [];
  const used = new Set<string>();
  const claim = (wanted: string) => {
    let name = wanted;
    let extra = 2;
    while (used.has(name.toLowerCase())) {
      const dot = wanted.lastIndexOf(".");
      name = dot > 0 ? `${wanted.slice(0, dot)}-${extra}${wanted.slice(dot)}` : `${wanted}-${extra}`;
      extra += 1;
    }
    used.add(name.toLowerCase());
    return name;
  };
  for (const message of messages) {
    for (const part of message.parts) {
      if (!part.text.startsWith("data:") || part.text.length > UPLOAD_CHARS) continue;
      const mime = mimeOf(part.text);
      const image = part.kind === "image" || mime.startsWith("image/");
      if (!image && !part.filename) continue;
      const filename = claim(
        safeUploadName(part.filename || "") ||
          `${image ? "picture" : "file"}-${(image ? images.length : others.length) + 1}.${image ? extensionFor(mime) : "bin"}`,
      );
      const item = { filename, mimeType: mime, dataUrl: part.text };
      if (image) images.push(item);
      else others.push(item);
    }
  }
  return [...images.slice(-3), ...others.slice(-2)];
}

export function filePrompt(transcript: string, instruction: string, files: ContextFile[]) {
  const latest = [...files].reverse().find((file) => file.mimeType.startsWith("image/"));
  const listing =
    files.length === 0
      ? ""
      : [
          "",
          "These files are already uploaded in the code interpreter container. Use their exact bytes.",
          "Do not draw, generate, or replace a picture that was already uploaded.",
          ...files.map((file) => `- ${file.filename}`),
          latest
            ? `The latest picture in this conversation is ${latest.filename}. Embed that file itself. Do not copy a picture out of an older document, and do not create a new drawing.`
            : "",
        ]
          .filter(Boolean)
          .join("\n");
  return `${transcript}${listing}\n\nCreate the file for this request:\n${instruction}`.trim();
}

export async function conversationText(messages: ContextMessage[]) {
  const lines: string[] = [];
  for (const message of messages) {
    const content = await messageContent(message, false);
    const text = typeof content === "string" ? content : content.filter((part) => part.type === "text").map((part) => part.text).join("\n");
    if (!text.trim()) continue;
    lines.push(`${message.authorType === "assistant" ? "assistant" : "user"}: ${text}`);
  }
  const joined = lines.join("\n\n");
  if (joined.length <= 12_000) return joined;
  return `Earlier conversation was shortened.\n\n${joined.slice(-12_000)}`;
}

export type SourcePicture = {
  mimeType: "image/png" | "image/jpeg";
  dataUrl: string;
};

export type PictureRequest = "edit" | "create" | "look" | "missing";

type PictureMessage = {
  authorType: string;
  parts: { kind: string; text: string; filename?: string | null }[];
};

function keptImage(part: PictureMessage["parts"][number]): SourcePicture | null {
  if (part.kind !== "image") return null;
  if (part.text.length > 8_000_000) return null;
  if (part.text.startsWith("data:image/png")) return { mimeType: "image/png", dataUrl: part.text };
  if (part.text.startsWith("data:image/jpeg")) return { mimeType: "image/jpeg", dataUrl: part.text };
  return null;
}

export function sourcePictures(messages: PictureMessage[], words: string): SourcePicture[] {
  const many = /\b(both|these|the first|the second)\b/i.test(words);
  if (many) {
    const all = messages.flatMap((message) => message.parts.map(keptImage).filter((item): item is SourcePicture => Boolean(item)));
    return all.slice(-5);
  }
  const latestUser = [...messages].reverse().find((message) => message.authorType !== "assistant");
  const attached = latestUser?.parts.map(keptImage).filter((item): item is SourcePicture => Boolean(item)) ?? [];
  if (attached.length > 0) return attached.slice(0, 5);
  const found: { picture: SourcePicture; fromUser: boolean }[] = [];
  for (const message of messages) {
    const fromUser = message.authorType !== "assistant";
    for (const part of message.parts) {
      const picture = keptImage(part);
      if (picture) found.push({ picture, fromUser });
    }
  }
  if (found.length === 0) return [];
  const latest = found[found.length - 1].picture;
  const original = [...found].reverse().find((item) => item.fromUser)?.picture;
  if (original && original.dataUrl !== latest.dataUrl) return [original, latest];
  return [latest];
}

export function classifyPictureRequest(words: string, previousWasPicture: boolean, hasSource: boolean): PictureRequest | null {
  const text = words.trim().toLowerCase();
  if (!text) return hasSource ? "look" : null;
  const newSubject =
    /\b(draw|paint|sketch|generate)\b/.test(text) ||
    /\b(create|make)\s+(me\s+)?(a|an)\s+(new\s+)?(picture|image|drawing|photo)\b/.test(text);
  const namesPicture =
    /\b(recreate|redraw|re-create)\b/.test(text) ||
    /\b(this|that|the|those|these)\s+(image|picture|photo|photograph)s?\b/.test(text) ||
    (/\b(edit|modify|change|alter|recolor|recolour)\b/.test(text) && /\b(image|picture|photo|background|it)\b/.test(text)) ||
    (/\bbackground\b/.test(text) && hasSource);
  const asksChange = /\b(recreate|redraw|re-create|edit|modify|change|alter|recolor|recolour)\b/.test(text);
  const question = /\b(what|who|which|describe|how many|tell me)\b/.test(text);
  const refersBack =
    /\b(same|those|original|again|keep|still|zoom(?:ed)?|style|outfits?|robes?|cloaks?|before|previous)\b/.test(text);
  if (question && !asksChange && !namesPicture && !hasSource) return null;
  if ((question && !asksChange) || (namesPicture && !asksChange && !newSubject && !refersBack)) return hasSource ? "look" : "missing";
  if (newSubject && !namesPicture && !refersBack) return "create";
  const followUp = previousWasPicture && !newSubject && /\b(make|change|add|remove|turn|give|put)\b/.test(text);
  if (namesPicture || followUp || (previousWasPicture && refersBack)) return hasSource ? "edit" : "missing";
  return null;
}
