export type ToolDraft = {
  name: string;
  buttonLabel: string;
  explanation: string;
  instructions: string;
  fields: { label: string; required: boolean }[];
};

function plainFieldLabel(value: string) {
  const label = value.replace(/\s*[([（](required|optional)[)\]）]\s*$/i, "").trim();
  if (!label || /[{}\[\]"`]/.test(label) || label.includes("},{")) return "";
  return label;
}

function clean(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length > max) return "";
  return text;
}

const secretPattern = /sk-[A-Za-z0-9_-]{8,}|xai-[A-Za-z0-9_-]{8,}/i;

export function readToolDraft(body: unknown): ToolDraft | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if ("apiKey" in record || "password" in record || "vaultSecret" in record || "schoolKey" in record) return null;
  const name = clean(record.name, 80);
  const buttonLabel = clean(record.buttonLabel, 40);
  const explanation = clean(record.explanation, 400);
  const instructions = typeof record.instructions === "string" ? record.instructions.replace(/\s+/g, " ").trim() : "";
  if (!name || name.length < 2 || !buttonLabel || !explanation || explanation.length < 2) return null;
  if (instructions.length < 2 || instructions.length > 4000 || secretPattern.test(instructions)) return null;
  if (!Array.isArray(record.fields) || record.fields.length < 1 || record.fields.length > 8) return null;
  const fields: ToolDraft["fields"] = [];
  const seen = new Set<string>();
  for (const item of record.fields) {
    if (!item || typeof item !== "object") return null;
    const field = item as Record<string, unknown>;
    const label = plainFieldLabel(clean(field.label, 80));
    if (!label) return null;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    fields.push({ label, required: field.required !== false });
  }
  if (fields.length === 0) return null;
  return { name, buttonLabel, explanation, instructions, fields };
}

export function readToolName(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if ("apiKey" in record || "password" in record || "vaultSecret" in record || "schoolKey" in record) return null;
  const name = clean(record.name, 80);
  return name.length >= 2 ? name : null;
}
