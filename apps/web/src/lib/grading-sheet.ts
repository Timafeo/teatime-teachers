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
  let score: number | null;
  let justification: string;
  if (parts) {
    score = null;
    justification = "";
  } else if (blank) {
    const unmarked = (value.score === undefined || value.score === null) && (value.justification === undefined || value.justification === "");
    if (!unmarked) return null;
    score = null;
    justification = "";
  } else {
    if (!finite(value.score) || value.score < 0 || value.score > maxScore) return null;
    if (typeof value.justification !== "string") return null;
    justification = value.justification.trim();
    if (justification.length < 1 || justification.length > 2000) return null;
    score = value.score;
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

/** Headings such as "1" and "(a)" group parts. Only a part with no further parts is marked. */
export function gradedPaths(items: SheetItem[], prefix = ""): string[] {
  const paths: string[] = [];
  items.forEach((item, index) => {
    const path = prefix ? `${prefix}/${index}` : String(index);
    if (item.sub_questions?.length) paths.push(...gradedPaths(item.sub_questions, path));
    else paths.push(path);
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

export type MarkChoice =
  | { source: "pass"; index: number }
  | { source: "written"; score: number; justification: string };

export function pathsThatDiffer(blank: Sheet, passes: Sheet[]) {
  return gradedPaths(blank.questions).filter((path) => {
    const scores = passes.map((pass) => itemAt(pass, path)?.score ?? null);
    return !scoresAgree(scores);
  });
}

export function markForPath(path: string, passes: Sheet[], choice: MarkChoice | undefined) {
  const item = itemAt(passes[0] ?? { questions: [] }, path);
  const scores = passes.map((pass) => itemAt(pass, path)?.score ?? null);
  if (!item || scores.some((score) => score === null)) return null;
  if (choice?.source === "written") {
    const note = choice.justification.trim();
    if (!finite(choice.score) || choice.score < 0 || choice.score > item.max_score) return null;
    if (note.length < 1 || note.length > 2000) return null;
    return { score: choice.score, justification: note };
  }
  if (scoresAgree(scores)) {
    const source = itemAt(passes[0], path);
    if (!source || source.score === null) return null;
    return { score: source.score, justification: source.justification };
  }
  if (!choice || choice.source !== "pass" || !Number.isInteger(choice.index) || choice.index < 0 || choice.index >= passes.length) return null;
  const source = itemAt(passes[choice.index], path);
  if (!source || source.score === null) return null;
  return { score: source.score, justification: source.justification };
}

export function selectionReady(blank: Sheet, passes: Sheet[], choices: Record<string, MarkChoice>) {
  if (passes.length < 1) return false;
  return gradedPaths(blank.questions).every((path) => markForPath(path, passes, choices[path]) !== null);
}

function projectItem(item: SheetItem, path: string, passes: Sheet[], choices: Record<string, MarkChoice>): SheetItem | null {
  if (item.sub_questions?.length) {
    const next: SheetItem = { question: item.question, max_score: item.max_score, score: null, justification: "" };
    const parts: SheetItem[] = [];
    for (const [index, child] of item.sub_questions.entries()) {
      const projected = projectItem(child, `${path}/${index}`, passes, choices);
      if (!projected) return null;
      parts.push(projected);
    }
    next.sub_questions = parts;
    return next;
  }
  const picked = markForPath(path, passes, choices[path]);
  if (!picked) return null;
  return {
    question: item.question,
    max_score: item.max_score,
    score: picked.score,
    justification: picked.justification,
  };
}

export function selectedSheet(blank: Sheet, passes: Sheet[], choices: Record<string, MarkChoice>): Sheet | null {
  const questions: SheetItem[] = [];
  for (const [index, item] of blank.questions.entries()) {
    const projected = projectItem(item, String(index), passes, choices);
    if (!projected) return null;
    questions.push(projected);
  }
  return { questions };
}

export function pdfProblem(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || comma < 0) return "That file needs to be a PDF.";
  if (dataUrl.length > 8_000_000) return "That file is too large to keep.";
  try {
    const binary = atob(dataUrl.slice(comma + 1));
    if (binary.length < 1) return "That file is empty.";
    if (binary.length > 5_500_000) return "That file is too large to keep.";
    if (!binary.startsWith("%PDF")) return "That file needs to be a PDF.";
  } catch {
    return "That file needs to be a PDF.";
  }
  return null;
}

export function markText(value: number) {
  return Number.isInteger(value) ? String(value) : String(value);
}
