import type { Sheet } from "./grading-sheet";

export const gradingCopy = {
  needsPdf: "That file needs to be a PDF.",
  emptyFile: "That file is empty.",
  tooLarge: "That file is too large to keep.",
  reading: "Reading the mark scheme.",
  ready: "The mark scheme has been read. You can mark a student's work.",
  unread: "The mark scheme could not be read.",
  marking: (current: number, total: number) => `Marking pass ${current} of ${total}.`,
  unusedPass: "That pass could not be used.",
  unmarked: "The work could not be marked.",
  stopped: "Marking stopped.",
  replaceScheme: "Replace the mark scheme? The questions and any marks will be cleared.",
  chooseMarks: "Choose a mark for each question that differed.",
  closed: "Your school has not connected this tool to your account.",
  needsOpenAi: "Pictures and files need an OpenAI key.",
  increase: "It looks like you're asking to use an attached file, but this is not available at the selected power level. Should we increase the level?",
  sendFailed: "That request could not be sent.",
};

const readWording = [
  "Read the PDF named mark-scheme.pdf. It is a mark scheme.",
  "Reply with one JSON object and nothing else. The first character is { and the last character is }.",
  'The object has "questions", an array of questions you found.',
  'Each question has "question" (its label), "max_score" (a number greater than 0), "score" (null), and "justification" ("").',
  'When a question has parts, add "sub_questions". Each part uses that same shape, including further parts.',
  "Copy the labels and maximum marks from the mark scheme. Do not award marks. Do not write a justification.",
  'If there are no questions, reply with {"questions":[]}.',
].join(" ");

const markWording = [
  "Read mark-scheme.pdf and student-work.pdf.",
  "The blank marking sheet follows. Fill score with a number from 0 through that item's max_score, and justification with the reason for that mark.",
  "Keep every label, maximum mark, order, and part the same. Do not add or remove questions or parts.",
  "Reply with one JSON object and nothing else. The first character is { and the last character is }.",
].join(" ");

export function readMarkSchemePrompt() {
  return readWording;
}

export function markStudentPrompt(sheet: Sheet) {
  return `${markWording}\n\n${JSON.stringify(sheet)}`;
}
