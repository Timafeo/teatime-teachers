import type { Sheet, SheetItem } from "./grading-sheet";

export const gradingCopy = {
  needsPdf: "That file needs to be a PDF.",
  emptyFile: "That file is empty.",
  tooLarge: "That file is too large to keep.",
  reading: "Reading the mark scheme.",
  ready: "The mark scheme has been read. You can mark a student's work.",
  chooseScheme: "Choose the mark scheme again.",
  chooseWork: "Choose the student's work again.",
  reevaluateScheme: "Reevaluate mark scheme",
  reevaluateMarks: "Reevaluate marks",
  unread: "The mark scheme could not be read.",
  marking: (current: number, total: number) => `Marking pass ${current} of ${total}.`,
  scanning: (page: number, total: number, pass: number, passes: number) => `Reading page ${page} of ${total}, pass ${pass} of ${passes}.`,
  unusedPass: "That pass could not be used.",
  unmarked: "The work could not be marked.",
  stopped: "Marking stopped.",
  replaceScheme: "Replace the mark scheme? The questions and any marks will be cleared.",
  chooseMarks: "Choose a mark for each question that differed.",
  differed: "These questions got different marks. Choose one pass, or write the mark you want.",
  agreed: "These questions got the same mark on every pass.",
  writeMark: "Write a different mark",
  ownMark: "Your mark",
  ownNote: "Your comment",
  chosenMarks: "Chosen marks",
  addPasses: "Add these passes",
  couldNotSave: "The marks could not be saved.",
  closed: "Your school has not connected this tool to your account.",
  needsOpenAi: "Pictures and files need an OpenAI key.",
  increase: "It looks like you're asking to use an attached file, but this is not available at the selected power level. Should we increase the level?",
  sendFailed: "That request could not be sent.",
};

const readWording = [
  "Build a blank marking sheet as JSON.",
  'The object has "questions", an array of the questions you found.',
  'A part that is actually marked has "question" (its label), "max_score" (a number greater than 0), "score" (null), and "justification" (an empty string).',
  'A number or letter that only groups parts, such as question 1 or part (a), is a heading. Give it "question", "max_score", and "sub_questions". Do not give a heading a score or a justification.',
  "Each part uses that same rule, including further parts. Only a part with no further parts is marked.",
  "Copy the labels and maximum marks from the mark scheme. Leave every marked score null and every marked justification empty.",
  "If there are no questions, use an empty questions array.",
  "Do not wrap the JSON in a markdown code block.",
].join(" ");

const markWording = [
  "The blank marking sheet follows. Fill a score and a justification only where an item has no parts.",
  "A score is a number from 0 through that item's max_score. A justification is a short comment that supports the mark.",
  "Where an item has parts, leave it without a score and without a justification. Those headings are not marked.",
  "Keep every label, maximum mark, order, and part the same. Do not add or remove questions or parts.",
  "Return the filled sheet as JSON. Do not wrap it in a markdown code block.",
].join(" ");

function clipReading(text: string) {
  if (text.length <= 45_000) return text;
  return `${text.slice(0, 45_000)}\n\nThe rest of this document was left out.`;
}

export function readMarkSchemePrompt() {
  return `Read the PDF named mark-scheme.pdf. It is a mark scheme. ${readWording}`;
}

export function readMarkSchemeFromReading(reading: string) {
  return `A mark scheme is written out below, page by page. ${readWording}\n\n${clipReading(reading)}`;
}

function presented(items: SheetItem[]): unknown[] {
  return items.map((item) =>
    item.sub_questions?.length
      ? { question: item.question, max_score: item.max_score, sub_questions: presented(item.sub_questions) }
      : { question: item.question, max_score: item.max_score, score: null, justification: "" },
  );
}

export function markStudentPrompt(sheet: Sheet) {
  return `Read mark-scheme.pdf and student-work.pdf. ${markWording}\n\n${JSON.stringify({ questions: presented(sheet.questions) })}`;
}

export function markStudentFromReading(scheme: string, work: string, sheet: Sheet) {
  return [
    `The mark scheme and the student's work are written out below, page by page. ${markWording}`,
    "",
    "Mark scheme:",
    clipReading(scheme),
    "",
    "Student work:",
    clipReading(work),
    "",
    JSON.stringify(sheet),
  ].join("\n");
}
