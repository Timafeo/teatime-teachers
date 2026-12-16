export const orchestratorInstruction = [
  "You sort the teacher's latest message into the parts a classroom tool should run.",
  "Set understood to false when you cannot tell what they want. Leave parts empty in that case.",
  "A written answer, explanation, or lesson idea is a reply.",
  "A picture, drawing, or image is a picture.",
  "A document, worksheet file, or downloadable file is a file.",
  "Include every part they asked for. A message may need more than one.",
  "Each instruction describes only that part. Do not add a picture or a file they did not ask for.",
  "If the latest message agrees to an offer, decide from what the assistant just offered.",
  "Yes after an offer to make a picture is a picture. Yes after an offer to make a file is a file.",
  "Yes after a written answer, with no offer to make a picture or a file, is a reply.",
  "Files the teacher already attached are context. Their names are not a request to create a picture or a file.",
  "Create a picture or a file only when the teacher's words ask for one.",
  "When the teacher attached files and did not add other words, the part is a reply that uses those files.",
  "Recreating or changing a picture already in the chat is a picture.",
  "Asking what a picture shows is a reply.",
  "A request to draw a new subject is a picture, and it is not a change to a picture already attached.",
].join(" ");

export const orchestratorJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["understood", "parts"],
  properties: {
    understood: { type: "boolean" },
    parts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "instruction"],
        properties: {
          kind: { type: "string", enum: ["reply", "picture", "file"] },
          instruction: { type: "string" },
        },
      },
    },
  },
};

export type PartKind = "reply" | "picture" | "file";

export type OrchestratorPart = {
  kind: PartKind;
  instruction: string;
};

export type ParsedDecision =
  | { ok: true; decision: { understood: false } }
  | { ok: true; decision: { understood: true; parts: OrchestratorPart[] } }
  | { ok: false };

export const chatNameInstruction = [
  "You name a teacher's chat from the conversation.",
  "Ignore greetings and vague requests, such as hey, hello, hi, help, ok, or yes.",
  "Set ready to false when you cannot yet tell what the conversation is really about.",
  "Set ready to true only when the topic is clear.",
  "The name is a few words with no quotes, such as Frog facts.",
].join(" ");

export const chatNameSchema = {
  type: "object",
  additionalProperties: false,
  required: ["ready", "name"],
  properties: {
    ready: { type: "boolean" },
    name: { type: "string" },
  },
};

export function parseChatName(raw: unknown) {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.ready !== true || typeof record.name !== "string") return null;
  const name = record.name.replace(/\s+/g, " ").replace(/^["']|["']$/g, "").trim();
  if (name.length < 2 || name.length > 60) return null;
  return name;
}

const kinds = new Set<PartKind>(["reply", "picture", "file"]);

export function parseOrchestratorDecision(raw: unknown): ParsedDecision {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw) as unknown;
    } catch {
      return { ok: false };
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false };
  const record = value as Record<string, unknown>;
  if (typeof record.understood !== "boolean" || !Array.isArray(record.parts)) return { ok: false };
  if (!record.understood || record.parts.length === 0) return { ok: true, decision: { understood: false } };

  const seen = new Set<PartKind>();
  const parts: OrchestratorPart[] = [];
  for (const item of record.parts) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return { ok: false };
    const part = item as Record<string, unknown>;
    if (typeof part.kind !== "string" || !kinds.has(part.kind as PartKind)) return { ok: false };
    if (typeof part.instruction !== "string") return { ok: false };
    const instruction = part.instruction.trim();
    if (!instruction) return { ok: false };
    const kind = part.kind as PartKind;
    if (seen.has(kind)) continue;
    seen.add(kind);
    parts.push({ kind, instruction });
  }
  if (parts.length === 0) return { ok: true, decision: { understood: false } };
  return { ok: true, decision: { understood: true, parts } };
}
