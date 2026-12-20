import { filledSheet, type Sheet, type SheetItem } from "./grading-sheet";

export type MarkLine = { label: string; max: number; path: number[] };

type RawMark = { question: string; score: number; justification: string };

function clip(text: string) {
  if (text.length <= 45_000) return text;
  return `${text.slice(0, 45_000)}\n\nThe rest of this document was left out.`;
}

export function markLines(items: SheetItem[], prefix: string[] = [], path: number[] = []): MarkLine[] {
  const lines: MarkLine[] = [];
  items.forEach((item, index) => {
    const nextPrefix = [...prefix, item.question];
    const nextPath = [...path, index];
    if (item.sub_questions?.length) lines.push(...markLines(item.sub_questions, nextPrefix, nextPath));
    else lines.push({ label: nextPrefix.join(" "), max: item.max_score, path: nextPath });
  });
  return lines;
}

function lineList(lines: MarkLine[]) {
  return lines.map((line) => `${line.label} — maximum ${line.max}`).join("\n");
}

export function localMarkPrompt(scheme: string, work: string, blank: Sheet) {
  return [
    "The mark scheme and the student's work are written out below.",
    'Mark every line. Return one JSON object with a "marks" array.',
    "The array has one object per line, in the same order.",
    'Each object has "question" (the line\'s label, copied exactly), "score" (a number from 0 through that line\'s maximum), and "justification" (a short comment).',
    "Do not add a line. Do not leave a line out. Do not wrap the JSON in a markdown code block.",
    "",
    "Lines:",
    lineList(markLines(blank.questions)),
    "",
    "Mark scheme:",
    clip(scheme),
    "",
    "Student work:",
    clip(work),
  ].join("\n");
}

export function localRepairPrompt(missing: MarkLine[]) {
  return [
    "These lines still need a mark. Return one JSON object with a \"marks\" array.",
    "One object per line, in this order.",
    'Each object has "question", "score", and "justification".',
    "Do not wrap the JSON in a markdown code block.",
    "",
    lineList(missing),
  ].join("\n");
}

function parseLoose(text: string) {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const candidates = [trimmed];
  const objectStart = trimmed.indexOf("{");
  const objectEnd = trimmed.lastIndexOf("}");
  const arrayStart = trimmed.indexOf("[");
  const arrayEnd = trimmed.lastIndexOf("]");
  if (objectStart >= 0 && objectEnd > objectStart) candidates.push(trimmed.slice(objectStart, objectEnd + 1));
  if (arrayStart >= 0 && arrayEnd > arrayStart) candidates.push(trimmed.slice(arrayStart, arrayEnd + 1));
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch {
      continue;
    }
  }
  return null;
}

function plain(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readMark(value: unknown): RawMark | null {
  if (!plain(value)) return null;
  const question = String(value.question ?? value.label ?? value.part ?? "").trim();
  const numeric = typeof value.score === "number" ? value.score : Number(String(value.score ?? "").match(/-?\d+(?:\.\d+)?/)?.[0]);
  if (!question || !Number.isFinite(numeric)) return null;
  const justification = String(value.justification ?? value.comment ?? "").trim().slice(0, 2000);
  return { question, score: numeric, justification: justification || "No comment was returned." };
}

function walkMarks(value: unknown, into: RawMark[]) {
  if (Array.isArray(value)) {
    for (const item of value) walkMarks(item, into);
    return;
  }
  if (!plain(value)) return;
  if (Array.isArray(value.sub_questions) && value.sub_questions.length > 0) {
    walkMarks(value.sub_questions, into);
    return;
  }
  const mark = readMark(value);
  if (mark) into.push(mark);
}

export function collectMarks(text: string) {
  const parsed = parseLoose(text);
  const into: RawMark[] = [];
  if (Array.isArray(parsed)) walkMarks(parsed, into);
  else if (plain(parsed) && Array.isArray(parsed.marks)) walkMarks(parsed.marks, into);
  else if (plain(parsed) && Array.isArray(parsed.questions)) walkMarks(parsed.questions, into);
  return into;
}

function norm(label: string) {
  return label.toLowerCase().replace(/question/g, "").replace(/[^a-z0-9]+/g, "");
}

function pathKey(line: MarkLine) {
  return line.path.join("/");
}

export function assignMarks(lines: MarkLine[], marks: RawMark[]) {
  const assigned = new Map<string, { score: number; justification: string }>();
  const used = new Set<number>();
  function take(line: MarkLine, mark: RawMark) {
    assigned.set(pathKey(line), {
      score: Math.min(line.max, Math.max(0, mark.score)),
      justification: mark.justification,
    });
  }
  marks.forEach((mark, index) => {
    const key = norm(mark.question);
    const hits = lines.filter((line) => !assigned.has(pathKey(line)) && norm(line.label) === key);
    if (hits.length !== 1) return;
    take(hits[0], mark);
    used.add(index);
  });
  const openLines = lines.filter((line) => !assigned.has(pathKey(line)));
  const openMarks = marks.filter((_, index) => !used.has(index));
  if (openLines.length > 0 && openLines.length === openMarks.length) {
    openLines.forEach((line, index) => take(line, openMarks[index]));
  }
  return {
    assigned,
    missing: lines.filter((line) => !assigned.has(pathKey(line))),
  };
}

function cloneItem(item: SheetItem): SheetItem {
  const next: SheetItem = {
    question: item.question,
    max_score: item.max_score,
    score: null,
    justification: "",
  };
  if (item.sub_questions?.length) next.sub_questions = item.sub_questions.map(cloneItem);
  return next;
}

function fillItem(item: SheetItem, path: number[], assigned: Map<string, { score: number; justification: string }>) {
  if (item.sub_questions?.length) {
    item.sub_questions.forEach((child, index) => fillItem(child, [...path, index], assigned));
    item.score = null;
    item.justification = "";
    return;
  }
  const mark = assigned.get(path.join("/"));
  if (!mark) return;
  item.score = mark.score;
  item.justification = mark.justification;
}

export function sheetFromMarks(blank: Sheet, marks: RawMark[]) {
  const lines = markLines(blank.questions);
  const { assigned, missing } = assignMarks(lines, marks);
  if (missing.length > 0) return { text: null as string | null, missing };
  const questions = blank.questions.map(cloneItem);
  questions.forEach((item, index) => fillItem(item, [index], assigned));
  const text = JSON.stringify({ questions });
  return { text: filledSheet(text, blank) ? text : null, missing: [] as MarkLine[] };
}
