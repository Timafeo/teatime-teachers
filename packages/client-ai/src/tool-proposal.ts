export const toolReplyFormat = [
  "Your entire reply is one JSON object and nothing else. No markdown, no code fence, and no sentence before or after it.",
  "Use exactly these keys: understood, question, writtenOnly, name, buttonLabel, explanation, instructions, fields.",
  "understood is true or false. question is an empty string when understood is true. When understood is false, question is one short question and fields is an empty array.",
  "writtenOnly is true when the teacher gets writing back.",
  "name is a short tool name. buttonLabel is the words on the button. explanation is one sentence for the teacher about what they get back. instructions are hidden directions for the writer and are never shown.",
  "fields is an array of objects. Each object has label and required. label is plain words, such as Animal, with no colon, braces, or quotes. required is true or false.",
  'Copy this shape: {"understood":true,"question":"","writtenOnly":true,"name":"Animal haiku","buttonLabel":"Write the haiku","explanation":"A haiku about the animal the teacher names.","instructions":"Write a haiku about the animal in Animal.","fields":[{"label":"Animal","required":true}]}',
].join(" ");

export const toolDesignInstruction = [
  "You design one written tool for a teacher from a task they repeat. You are not doing the task.",
  toolReplyFormat,
  "Never ask for a field value, such as today's topic or a student's name. Those values are typed later, on the form.",
  "Set understood to true and fill the tool whenever you can name the writing and at least one detail that changes. Do that even if a small detail is unspoken. Set understood to false only when you cannot tell what kind of writing they want back. Then put one short question in question. Leave the other text fields as empty strings and fields as an empty array.",
  "A greeting, or a request that only says to make a tool, is not understood.",
  "If they say they make jokes about a computer science topic, that is already clear: the result is a short joke, and the changing detail is the topic. A joke is writing.",
  "Always set writtenOnly to true. A joke, a comment, a question, or any text they want back is a written tool. Words like make, generate, or tool do not mean a picture.",
  "Set understood to true and writtenOnly to true when the kind of writing and the changing details are clear.",
  "name is a few plain words, such as Comp Sci joke maker.",
  "buttonLabel is a short verb phrase, such as Write the joke.",
  "explanation is one or two plain sentences for the teacher about what they get back, such as a short computer science joke for the topic they type. Write it as a description, not as directions to a model. Do not tell the writer what to do, and do not repeat the hidden instructions.",
  "instructions are hidden wording used on every run and are never shown to the teacher. Put details that stay the same there, such as the year group, the tone, and what not to assume. For a joke about a computer science topic, say to write a short fun joke a year 10 student can understand, and not to assume knowledge beyond the topic. Tell the writer to use the field values. Do not include a key, a password, or a secret.",
  "fields are only details that change from run to run. A label is plain words, such as Topic or Student Name. Never put braces, commas, quotes, or JSON in a label. Mark required true when the result needs that detail. Do not put a stable detail, such as year 10, in a field unless the teacher says it changes.",
  "Design one tool. If they describe two tasks, use the first clear task.",
].join(" ");

export const toolProposalSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    understood: { type: "boolean" },
    question: { type: "string" },
    writtenOnly: { type: "boolean" },
    name: { type: "string" },
    buttonLabel: { type: "string" },
    explanation: { type: "string" },
    instructions: { type: "string" },
    fields: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          label: { type: "string" },
          required: { type: "boolean" },
        },
        required: ["label", "required"],
      },
    },
  },
  required: ["understood", "question", "writtenOnly", "name", "buttonLabel", "explanation", "instructions", "fields"],
} as const;

export type ToolFieldDraft = { label: string; required: boolean };

export type ToolProposal =
  | { kind: "ask"; question: string }
  | { kind: "written-only" }
  | { kind: "rejected" }
  | {
      kind: "ready";
      name: string;
      buttonLabel: string;
      explanation: string;
      instructions: string;
      fields: ToolFieldDraft[];
    };

const askForDetails = "What do you usually type in, and what do you want back?";

function plainLabel(value: string) {
  const text = value
    .replace(/\s*[([（](required|optional)[)\]）]\s*$/i, "")
    .replace(/\s*[:：]\s*(required|optional)\s*$/i, "")
    .replace(/[:：]\s*$/, "")
    .trim();
  if (!text || text !== text.toLowerCase()) return text;
  return text.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function fieldHasBadLabel(item: unknown) {
  if (typeof item === "string") return labelHasJson(plainLabel(item));
  if (!item || typeof item !== "object") return false;
  const field = item as { label?: unknown; name?: unknown };
  return labelHasJson(field.label) || labelHasJson(field.name);
}

function labelHasJson(value: unknown) {
  return typeof value === "string" && (/[{}\[\]"`]/.test(value) || value.includes("},{"));
}

function clean(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return "";
  return text.length <= max ? text : text.slice(0, max).trim();
}

export function parseToolProposal(raw: string): ToolProposal | null {
  const record = proposalRecord(raw);
  if (!record) return null;
  const listed = fieldList(firstValue(record, ["fields", "questions", "inputs", "formFields", "form"]));
  if (listed && listed.length > 0 && listed.every((item) => fieldHasBadLabel(item))) return { kind: "rejected" };
  const ready = readyTool(record);
  if (ready) return ready;
  if (flag(record.writtenOnly) === false) return { kind: "written-only" };
  const understood = flag(record.understood ?? record.ready);
  const question = clean(firstValue(record, ["question", "ask"]), 240);
  if (understood === false || understood === true || question) return { kind: "ask", question: question || askForDetails };
  return null;
}

function proposalRecord(raw: string) {
  const records = collectValues(raw).flatMap((value) => {
    const record = unwrap(value);
    return record ? [record] : [];
  });
  for (let index = records.length - 1; index >= 0; index -= 1) {
    if (readyTool(records[index])) return records[index];
  }
  return records[0] ?? null;
}

function collectValues(raw: string) {
  const found: unknown[] = [];
  const texts = [raw.trim()];
  for (const match of raw.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) texts.push(match[1].trim());
  for (const text of texts) {
    const direct = parseJson(text);
    if (direct !== null) found.push(direct);
    for (const slice of objectSlices(text)) {
      const parsed = parseJson(slice);
      if (parsed !== null) found.push(parsed);
    }
  }
  return found;
}

function objectSlices(text: string) {
  const slices: string[] = [];
  let start = -1;
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === "{") {
      if (depth === 0) start = index;
      depth += 1;
    } else if (char === "}" && depth > 0) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        slices.push(text.slice(start, index + 1));
        start = -1;
      }
    }
  }
  return slices;
}

function parseJson(text: string) {
  for (const candidate of [text, text.replace(/,\s*([}\]])/g, "$1")]) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch {
      continue;
    }
  }
  return null;
}

function unwrap(value: unknown): Record<string, unknown> | null {
  if (Array.isArray(value)) return unwrap(value[0]);
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  for (const key of ["tool", "proposal", "result", "data", "response", "output"]) {
    const inner = record[key];
    if (!inner || typeof inner !== "object" || Array.isArray(inner)) continue;
    const nested = inner as Record<string, unknown>;
    if (firstValue(nested, ["name", "title", "fields", "questions"])) return nested;
  }
  return record;
}

function firstValue(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    if (record[key] != null && record[key] !== "") return record[key];
  }
  return undefined;
}

function flag(value: unknown) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string" && /^(true|yes)$/i.test(value.trim())) return true;
  if (typeof value === "string" && /^(false|no)$/i.test(value.trim())) return false;
  return null;
}

function fieldList(value: unknown): unknown[] | null {
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return [];
    if (text.startsWith("[") || text.startsWith("{")) {
      const parsed = parseJson(text);
      if (parsed) return fieldList(parsed);
    }
    if (text.includes(",")) return text.split(",").map((part) => part.trim()).filter(Boolean);
    return [text];
  }
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).map(([key, item]) => {
      if (item && typeof item === "object" && !Array.isArray(item)) return { label: key, ...(item as Record<string, unknown>) };
      return { label: key, required: item };
    });
  }
  return null;
}

function fieldDraft(item: unknown): ToolFieldDraft | null {
  if (typeof item === "string") {
    const optional = /\boptional\b/i.test(item);
    const label = plainLabel(clean(item, 80));
    if (!label || labelHasJson(label)) return null;
    return { label, required: !optional };
  }
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const field = item as Record<string, unknown>;
  const label = plainLabel(clean(firstValue(field, ["label", "name", "field", "title", "question", "id"]), 80));
  if (!label || labelHasJson(label)) return null;
  const marker = firstValue(field, ["required", "optional"]);
  const required = field.optional === true || flag(marker) === false || (typeof marker === "string" && /optional/i.test(marker)) ? false : true;
  return { label, required };
}

function readyTool(record: Record<string, unknown>): ToolProposal | null {
  const name = clean(firstValue(record, ["name", "title", "toolName", "tool_name"]), 80);
  const buttonLabel = clean(firstValue(record, ["buttonLabel", "button_label", "button", "buttonText", "submitLabel"]), 40) || "Write it";
  const explanation = clean(firstValue(record, ["explanation", "description", "summary", "blurb"]), 400) || name;
  const instructions =
    clean(firstValue(record, ["instructions", "instruction", "prompt", "system", "systemPrompt", "directions"]), 4000) ||
    "Use the answers the teacher types. Do not invent facts they did not give.";
  if (!name || name.length < 2 || !buttonLabel || !explanation || explanation.length < 2 || instructions.length < 2) return null;
  if (/sk-[A-Za-z0-9_-]{8,}|xai-[A-Za-z0-9_-]{8,}/i.test(instructions)) return null;
  const listed = fieldList(firstValue(record, ["fields", "questions", "inputs", "formFields", "form"]));
  if (!listed || listed.length < 1 || listed.length > 8) return null;
  const fields: ToolFieldDraft[] = [];
  const seen = new Set<string>();
  for (const item of listed) {
    const draft = fieldDraft(item);
    if (!draft) continue;
    const key = draft.label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    fields.push(draft);
  }
  if (fields.length === 0) return null;
  return { kind: "ready", name, buttonLabel, explanation, instructions, fields };
}
