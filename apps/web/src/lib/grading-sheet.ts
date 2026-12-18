export type SheetItem = {
  question: string;
  max_score: number;
  score: number | null;
  justification: string;
  sub_questions?: SheetItem[];
};

export type Sheet = { questions: SheetItem[] };

const fields = new Set(["question", "max_score", "score", "justification", "sub_questions"]);

function plain(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readItem(value: unknown, blank: boolean, depth: number, state: { nodes: number }): SheetItem | null {
  if (depth > 8 || !plain(value)) return null;
  if (Object.keys(value).some((key) => !fields.has(key))) return null;
  state.nodes += 1;
  if (state.nodes > 200) return null;
  const question = value.question;
  if (typeof question !== "string" || question.length < 1 || question.length > 200) return null;
  const maxScore = value.max_score;
  if (!finite(maxScore) || maxScore <= 0 || maxScore > 1000) return null;
  let score: number | null;
  let justification: string;
  if (blank) {
    if (value.score !== null || value.justification !== "") return null;
    score = null;
    justification = "";
  } else {
    if (!finite(value.score) || value.score < 0 || value.score > maxScore) return null;
    if (typeof value.justification !== "string") return null;
    justification = value.justification.trim();
    if (justification.length < 1 || justification.length > 2000) return null;
    score = value.score;
  }
  let parts: SheetItem[] | undefined;
  if ("sub_questions" in value) {
    if (!Array.isArray(value.sub_questions)) return null;
    parts = [];
    for (const child of value.sub_questions) {
      const item = readItem(child, blank, depth + 1, state);
      if (!item) return null;
      parts.push(item);
    }
    if (parts.length === 0) parts = undefined;
  }
  const item: SheetItem = { question, max_score: maxScore, score, justification };
  if (parts) item.sub_questions = parts;
  return item;
}

function readSheet(value: unknown, blank: boolean): Sheet | null {
  if (!plain(value) || !Array.isArray(value.questions) || value.questions.length < 1) return null;
  if (Object.keys(value).some((key) => key !== "questions")) return null;
  const state = { nodes: 0 };
  const questions: SheetItem[] = [];
  for (const item of value.questions) {
    const read = readItem(item, blank, 1, state);
    if (!read) return null;
    questions.push(read);
  }
  return { questions };
}

export function blankSheetFromValue(value: unknown) {
  return readSheet(value, true);
}

export function blankSheetFromText(text: string) {
  const parsed = jsonObject(text);
  return parsed ? blankSheetFromValue(parsed) : null;
}

function sameShape(blank: SheetItem, filled: SheetItem): boolean {
  if (blank.question !== filled.question || blank.max_score !== filled.max_score) return false;
  const left = blank.sub_questions ?? [];
  const right = filled.sub_questions ?? [];
  if (left.length !== right.length) return false;
  return left.every((item, index) => sameShape(item, right[index]));
}

export function filledSheet(text: string, blank: Sheet) {
  const parsed = jsonObject(text);
  const filled = parsed ? readSheet(parsed, false) : null;
  if (!filled || filled.questions.length !== blank.questions.length) return null;
  const matches = filled.questions.every((item, index) => sameShape(blank.questions[index], item));
  return matches ? filled : null;
}

function jsonObject(text: string) {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}") || trimmed.length > 100_000) return null;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return null;
  }
}

export function itemPaths(items: SheetItem[], prefix = ""): string[] {
  const paths: string[] = [];
  items.forEach((item, index) => {
    const path = prefix ? `${prefix}/${index}` : String(index);
    paths.push(path);
    if (item.sub_questions?.length) paths.push(...itemPaths(item.sub_questions, path));
  });
  return paths;
}

export function itemAt(sheet: Sheet, path: string) {
  const indexes = path.split("/").map(Number);
  let items = sheet.questions;
  let item: SheetItem | undefined;
  for (const index of indexes) {
    item = items[index];
    if (!item) return null;
    items = item.sub_questions ?? [];
  }
  return item ?? null;
}

export function scoresAgree(scores: (number | null)[]) {
  return scores.length > 0 && scores.every((score) => score !== null && score === scores[0]);
}

export function leafTotal(items: SheetItem[], field: "score" | "max_score"): number {
  let total = 0;
  for (const item of items) {
    if (item.sub_questions?.length) total += leafTotal(item.sub_questions, field);
    else total += field === "score" ? item.score ?? 0 : item.max_score;
  }
  return total;
}

export function chosenPass(path: string, passes: Sheet[], choices: Record<string, number>) {
  const scores = passes.map((pass) => itemAt(pass, path)?.score ?? null);
  if (scores.some((score) => score === null)) return null;
  if (scoresAgree(scores)) return 0;
  const choice = choices[path];
  if (!Number.isInteger(choice) || choice < 0 || choice >= passes.length) return null;
  return choice;
}

export function selectionReady(blank: Sheet, passes: Sheet[], choices: Record<string, number>) {
  if (passes.length < 1) return false;
  return itemPaths(blank.questions).every((path) => chosenPass(path, passes, choices) !== null);
}

function projectItem(item: SheetItem, path: string, passes: Sheet[], choices: Record<string, number>): SheetItem | null {
  const pick = chosenPass(path, passes, choices);
  if (pick === null) return null;
  const source = itemAt(passes[pick], path);
  if (!source) return null;
  const next: SheetItem = {
    question: item.question,
    max_score: item.max_score,
    score: source.score,
    justification: source.justification,
  };
  if (item.sub_questions?.length) {
    const parts: SheetItem[] = [];
    for (const [index, child] of item.sub_questions.entries()) {
      const projected = projectItem(child, `${path}/${index}`, passes, choices);
      if (!projected) return null;
      parts.push(projected);
    }
    next.sub_questions = parts;
  }
  return next;
}

export function selectedSheet(blank: Sheet, passes: Sheet[], choices: Record<string, number>): Sheet | null {
  const questions: SheetItem[] = [];
  for (const [index, item] of blank.questions.entries()) {
    const projected = projectItem(item, String(index), passes, choices);
    if (!projected) return null;
    questions.push(projected);
  }
  return { questions };
}

export function pdfProblem(dataUrl: string) {
  if (!dataUrl.startsWith("data:application/pdf")) return "That file needs to be a PDF.";
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return "That file needs to be a PDF.";
  if (dataUrl.length > 8_000_000) return "That file is too large to keep.";
  try {
    const bytes = atob(dataUrl.slice(comma + 1)).length;
    if (bytes < 1) return "That file is empty.";
    if (bytes > 5_500_000) return "That file is too large to keep.";
  } catch {
    return "That file needs to be a PDF.";
  }
  return null;
}

export function markText(value: number) {
  return Number.isInteger(value) ? String(value) : String(value);
}
