import { powerLevels, type PowerLevel } from "@teatime/client-ai";

/**
 * A classroom tool is one of these sequences. A future tool adds a sequence
 * here and a form that submits the answers. A one-step sequence is enough
 * for a simple tool. The hidden role and request are never rendered.
 */
export type WorkflowNode =
  | { type: "check"; id: string; all?: string[]; any?: string[]; message: string }
  | { type: "progress"; id: string; message: string; kind: "skip" | "done" }
  | { type: "decision"; id: string; field: string; whenPresent: WorkflowNode[]; whenAbsent: WorkflowNode[] }
  | ActionNode;

export type ActionNode = {
  type: "action";
  id: string;
  notice: string;
  show: boolean;
  role: string;
  request: string;
  ceiling?: PowerLevel;
  choice?: Record<string, string>;
};

export type ToolWorkflow = {
  id: string;
  nodes: WorkflowNode[];
  library?: ActionNode[];
};

export type TrailItem = { id: string; message: string; state: "active" | "done" | "skip" };

export type WorkflowCall = {
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  status: "completed" | "failed";
};

export class WorkflowError extends Error {
  constructor(
    message: string,
    readonly kind: "check" | "choice" | "empty" | "limit" | "model",
  ) {
    super(message);
  }
}

const lengthLine: Record<string, string> = {
  brief: "Write 2 or 3 sentences.",
  paragraph: "Write one paragraph of about 80 to 120 words.",
  detailed: "Write two short paragraphs.",
};

const familyRole = [
  "You write a report card comment a teacher can give to a family.",
  "Use a warm, direct voice. Use only the notes you are given. Do not invent grades, awards, or behaviour.",
  "If a section is empty, leave that topic out.",
  "Return only the comment, with no title and no explanation.",
].join(" ");

const commentCourse: ActionNode = {
  type: "action",
  id: "comment-course",
  notice: "Writing the family comment",
  show: true,
  role: familyRole,
  request: [
    "{{lengthLine}}",
    "Use the course connection in the private note, then write the comment from the original notes.",
    "Subject: {{subject}}",
    "Student name: {{studentName}}",
    "What is going well: {{positives}}",
    "What can improve: {{improvements}}",
    "Course material: {{curriculum}}",
    "Private note: {{phases.relate}}",
  ].join("\n"),
};

const commentNotes: ActionNode = {
  type: "action",
  id: "comment-notes",
  notice: "Writing the family comment",
  show: true,
  role: familyRole,
  request: [
    "{{lengthLine}}",
    "The course material was not used. Write the comment from the teacher's notes only.",
    "Subject: {{subject}}",
    "Student name: {{studentName}}",
    "What is going well: {{positives}}",
    "What can improve: {{improvements}}",
  ].join("\n"),
};

export const reportCardWorkflow: ToolWorkflow = {
  id: "report-card",
  library: [commentCourse],
  nodes: [
    { type: "check", id: "name", all: ["studentName"], message: "Add the student name." },
    { type: "check", id: "notes", any: ["positives", "improvements"], message: "Add what is going well, or what can improve." },
    {
      type: "decision",
      id: "course",
      field: "curriculum",
      whenPresent: [
        {
          type: "action",
          id: "relate",
          notice: "Checking the notes against the course",
          show: false,
          role: "You relate a teacher's notes to the course material they supplied. You do not write the family comment. You do not invent grades, awards, or behaviour.",
          request: [
            "Subject: {{subject}}",
            "Student name: {{studentName}}",
            "What is going well: {{positives}}",
            "What can improve: {{improvements}}",
            "Course material: {{curriculum}}",
            "Write a short private note on how those notes connect to that course material.",
            "If the course material does not connect, say so.",
            "Finish on a new line that is only one of these two lines:",
            "choice: course",
            "choice: notes",
            "Use choice: course when the notes connect to the course material. Use choice: notes when they do not.",
          ].join("\n"),
          choice: { course: "comment-course", notes: "comment-notes" },
        },
      ],
      whenAbsent: [
        { type: "progress", id: "skip-course", message: "Skipping the course check (none provided).", kind: "skip" },
        commentNotes,
      ],
    },
    { type: "progress", id: "completed", message: "Completed!", kind: "done" },
  ],
};

function oneStep(id: string, notice: string, role: string, request: string, checks: WorkflowNode[]): ToolWorkflow {
  return {
    id,
    nodes: [
      ...checks,
      { type: "action", id: "write", notice, show: true, role, request },
      { type: "progress", id: "completed", message: "Completed!", kind: "done" },
    ],
  };
}

export const ealWorkflow = oneStep(
  "eal-adjuster",
  "Rewriting the text",
  "Rewrite the text so a student at the requested reading level can read it. Keep the meaning. Do not add facts that are not in the text. Return only the rewritten text. If no vocabulary words are listed, do not force any word.",
  "Lexile level: {{level}}\nVocabulary words that must be used: {{keep}}\nText: '{{text}}'",
  [{ type: "check", id: "text", all: ["text"], message: "Add the text to modify." }],
);

export const assessmentWorkflow = oneStep(
  "assessment-generator",
  "Writing the questions",
  "You write a multiple choice assessment. Return only the test.",
  "Create a multiple choice test for grade {{grade}}. There should be {{count}} questions. Detailed content: {{content}}.",
  [{ type: "check", id: "content", all: ["content"], message: "Add the content for the assessment." }],
);

export const contentWorkflow = oneStep(
  "content-generator",
  "Writing the class text",
  "You are a tool specializing in creating content to be used in class as a teaching resource. You may be asked to create a story, article, or other written work on a specific topic. You are a tool, and you do not converse with the user. You simply complete the request by generating the requested material.",
  "Create a {{kind}} for {{grade}}. The length of the resulting text should be {{length}}. Here is the content you should cover: '{{topic}}'. Any additional requirements will be listed here: '{{extra}}'.",
  [{ type: "check", id: "fields", all: ["kind", "length", "topic"], message: "Add the type, the length, and the topic." }],
);

export const packagedWorkflows: Record<string, ToolWorkflow> = {
  "report-card": reportCardWorkflow,
  "eal-adjuster": ealWorkflow,
  "assessment-generator": assessmentWorkflow,
  "content-generator": contentWorkflow,
};

export function customWorkflow(instructions: string, fields: { id: string; label: string; required: boolean }[]): ToolWorkflow {
  const required = fields.filter((field) => field.required).map((field) => field.id);
  const request = fields.map((field) => `${field.label}: {{${field.id}}}`).join("\n");
  return oneStep(
    "custom",
    "Writing the result",
    instructions,
    request || "Write the result the teacher asked for.",
    required.length > 0 ? [{ type: "check", id: "fields", all: required, message: "Fill in the required questions." }] : [],
  );
}

export function prepareAnswers(answers: Record<string, string>) {
  const next: Record<string, string> = {};
  let total = 0;
  for (const [key, value] of Object.entries(answers)) {
    const text = value.trim().slice(0, 8000);
    total += text.length;
    if (total > 12000) throw new WorkflowError("That result could not be written.", "check");
    next[key] = text;
  }
  next.lengthLine =
    next.length === "custom" && next.customLength?.trim()
      ? `Write the comment at this length: ${next.customLength.trim()}`
      : (lengthLine[next.length] ?? lengthLine.paragraph);
  return next;
}

export function assertWorkflow(workflow: ToolWorkflow, answers: Record<string, string>) {
  const ready = prepareAnswers(answers);
  checkNodes(workflow.nodes, ready);
  return ready;
}

function filled(answers: Record<string, string>, key: string) {
  return Boolean(answers[key]?.trim());
}

function checkNodes(nodes: WorkflowNode[], answers: Record<string, string>) {
  for (const node of nodes) {
    if (node.type === "check") {
      if (node.all?.some((key) => !filled(answers, key)) || (node.any && !node.any.some((key) => filled(answers, key)))) {
        throw new WorkflowError(node.message, "check");
      }
    }
    if (node.type === "decision") checkNodes(filled(answers, node.field) ? node.whenPresent : node.whenAbsent, answers);
  }
}

function fill(template: string, answers: Record<string, string>, phases: Record<string, string>) {
  return template.replace(/\{\{\s*(phases\.)?([A-Za-z0-9_-]+)\s*\}\}/g, (_match, phase: string, key: string) => {
    if (phase) return phases[key] ?? "";
    return answers[key]?.trim() ? answers[key] : "(not provided)";
  });
}

function splitChoice(text: string, allowed: Record<string, string>) {
  const lines = text.trim().split("\n");
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const match = lines[index].match(/choice\s*[:=]?\s*["']?([A-Za-z0-9-]+)/i);
    if (!match) continue;
    const token = match[1].toLowerCase();
    if (!allowed[token]) continue;
    const kept = lines[index].replace(match[0], "").replace(/\s{2,}/g, " ").trim();
    return { body: [...lines.slice(0, index), kept, ...lines.slice(index + 1)].join("\n").trim(), next: allowed[token] };
  }
  const localChoice = Boolean(allowed.course && allowed.notes && Object.keys(allowed).length === 2);
  if (!localChoice) return null;
  if (/does not connect|doesn't connect|do not connect|no connection/i.test(text)) {
    return { body: text.trim(), next: allowed.notes };
  }
  const last = lines[lines.length - 1] ?? "";
  const words = [...last.matchAll(/\b([A-Za-z0-9-]+)\b/g)].map((item) => item[1].toLowerCase());
  for (let index = words.length - 1; index >= 0; index -= 1) {
    const token = words[index];
    if (!allowed[token]) continue;
    const only = last.trim().replace(/[.!]+$/, "").trim().toLowerCase() === token;
    return { body: [...lines.slice(0, -1), only ? "" : last].join("\n").trim(), next: allowed[token] };
  }
  return { body: text.trim(), next: allowed.course };
}

export function cappedLevel(selected: PowerLevel, ceiling?: PowerLevel): PowerLevel {
  if (!ceiling) return selected;
  return powerLevels.indexOf(ceiling) > powerLevels.indexOf(selected) ? ceiling : selected;
}

export type WorkflowHost = {
  teacherLevel: PowerLevel;
  modelFor: (level: PowerLevel) => string;
  onProgress: (item: TrailItem) => void;
  onDelta: (text: string) => void;
  onModel: (model: string) => void;
  onCall: (call: WorkflowCall) => Promise<void>;
  complete: (input: { role: string; request: string; model: string }) => Promise<{ text: string; model: string; inputTokens: number | null; outputTokens: number | null }>;
  stream: (input: { role: string; request: string; model: string }) => Promise<{ text: string; model: string; inputTokens: number | null; outputTokens: number | null }>;
};

export async function walkWorkflow(workflow: ToolWorkflow, answers: Record<string, string>, host: WorkflowHost) {
  const ready = prepareAnswers(answers);
  const actions = new Map<string, ActionNode>();
  indexActions(workflow.nodes, actions);
  for (const action of workflow.library ?? []) actions.set(action.id, action);
  const state = { calls: 0, seen: new Set<string>(), phases: {} as Record<string, string>, visible: "" };
  await walkNodes(workflow.nodes, ready, actions, state, host);
  if (!state.visible.trim()) throw new WorkflowError("The result could not be written.", "empty");
  return state.visible;
}

function indexActions(nodes: WorkflowNode[], into: Map<string, ActionNode>) {
  for (const node of nodes) {
    if (node.type === "action") into.set(node.id, node);
    if (node.type === "decision") {
      indexActions(node.whenPresent, into);
      indexActions(node.whenAbsent, into);
    }
  }
}

async function walkNodes(nodes: WorkflowNode[], answers: Record<string, string>, actions: Map<string, ActionNode>, state: RunState, host: WorkflowHost) {
  for (const node of nodes) {
    if (node.type === "check") {
      if (node.all?.some((key) => !filled(answers, key)) || (node.any && !node.any.some((key) => filled(answers, key)))) {
        throw new WorkflowError(node.message, "check");
      }
    } else if (node.type === "progress") {
      host.onProgress({ id: node.id, message: node.message, state: node.kind === "skip" ? "skip" : "done" });
    } else if (node.type === "decision") {
      await walkNodes(filled(answers, node.field) ? node.whenPresent : node.whenAbsent, answers, actions, state, host);
    } else {
      await runAction(node, answers, actions, state, host);
    }
  }
}

type RunState = { calls: number; seen: Set<string>; phases: Record<string, string>; visible: string };

async function runAction(node: ActionNode, answers: Record<string, string>, actions: Map<string, ActionNode>, state: RunState, host: WorkflowHost) {
  if (state.seen.has(node.id)) throw new WorkflowError("That result could not be written.", "choice");
  if (state.calls >= 8) throw new WorkflowError("That result could not be written.", "limit");
  state.seen.add(node.id);
  state.calls += 1;
  host.onProgress({ id: node.id, message: node.notice, state: "active" });
  const level = cappedLevel(host.teacherLevel, node.ceiling);
  const model = host.modelFor(level);
  if (!model) throw new WorkflowError("Nothing at this power, or below it, can write that.", "model");
  const request = fill(node.request, answers, state.phases).slice(0, 12000);
  const run = node.show ? host.stream : host.complete;
  let result: { text: string; model: string; inputTokens: number | null; outputTokens: number | null };
  try {
    result = await run({ role: node.role, request, model });
  } catch (caught) {
    await host.onCall({ model, inputTokens: null, outputTokens: null, status: "failed" });
    throw caught;
  }
  if (!result.text.trim()) {
    await host.onCall({ model: result.model || model, inputTokens: result.inputTokens, outputTokens: result.outputTokens, status: "failed" });
    throw new WorkflowError("The result could not be written.", "empty");
  }
  await host.onCall({
    model: result.model || model,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    status: "completed",
  });
  host.onModel(result.model || model);
  let stored = result.text.trim();
  if (node.choice) {
    const picked = splitChoice(stored, node.choice);
    if (!picked) throw new WorkflowError("The result could not be written.", "choice");
    stored = picked.body;
    state.phases[node.id] = stored;
    host.onProgress({ id: node.id, message: node.notice, state: "done" });
    const next = actions.get(picked.next);
    if (!next) throw new WorkflowError("That result could not be written.", "choice");
    await runAction(next, answers, actions, state, host);
    return;
  }
  state.phases[node.id] = stored;
  host.onProgress({ id: node.id, message: node.notice, state: "done" });
  if (node.show) {
    state.visible = stored;
    return;
  }
}
