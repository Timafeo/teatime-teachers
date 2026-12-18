import { capability, chooseModel, isPowerLevel, minimumLevel } from "@teatime/client-ai";
import { NextResponse } from "next/server";
import { toolReach } from "../../../../../lib/account-access";
import { rejectsRawSecret } from "../../../../../lib/auth-request";
import { markStudentPrompt, readMarkSchemePrompt, gradingCopy } from "../../../../../lib/grading-copy";
import { blankSheetFromValue, pdfProblem, type Sheet } from "../../../../../lib/grading-sheet";
import { callEgress } from "../../../../../lib/egress";
import { recordCustomToolUse } from "../../../../../lib/custom-tools";
import { fileCapability, loadSchoolOpenAi, schoolModelIds, setSchoolStreak } from "../../../../../lib/school-media";

const banned = ["prompt", "messages", "instructions", "steps", "workflow", "output", "apiKey", "password", "vaultSecret", "schoolKey"];

function pdfFile(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const file = value as { filename?: unknown; dataUrl?: unknown };
  if (typeof file.filename !== "string" || typeof file.dataUrl !== "string") return null;
  if (pdfProblem(file.dataUrl)) return null;
  return { filename: "mark-scheme.pdf", mimeType: "application/pdf", dataUrl: file.dataUrl };
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body) || banned.some((key) => key in body)) {
    return NextResponse.json({ error: gradingCopy.sendFailed }, { status: 400 });
  }
  const phase = body.phase === "read" || body.phase === "mark" ? body.phase : null;
  const level = typeof body.level === "string" && isPowerLevel(body.level) ? body.level : null;
  const markScheme = pdfFile(body.markScheme);
  if (!phase || !level || body.provider !== "openai" || !markScheme) {
    return NextResponse.json({ error: gradingCopy.sendFailed }, { status: 400 });
  }
  let sheet: Sheet | null = null;
  const files = [{ ...markScheme, filename: "mark-scheme.pdf" }];
  if (phase === "read") {
    if ("sheet" in body) return NextResponse.json({ error: gradingCopy.sendFailed }, { status: 400 });
  } else {
    sheet = blankSheetFromValue(body.sheet);
    const student = pdfFile(body.studentWork);
    if (!sheet || !student) return NextResponse.json({ error: gradingCopy.sendFailed }, { status: 400 });
    files.push({ ...student, filename: "student-work.pdf" });
  }
  const school = await loadSchoolOpenAi(body);
  if ("response" in school) return school.response;
  if ((await toolReach(school.userId, "ai-grading")) !== "school") {
    return NextResponse.json({ error: gradingCopy.closed }, { status: 403 });
  }
  const ids = await schoolModelIds(school);
  if (!ids) return fail(school, phase, null, null, null);
  const model = chooseModel(ids, level, fileCapability());
  if (!model) {
    const cover = minimumLevel(ids, capability.fileGeneration);
    if (cover) return NextResponse.json({ increase: true, level: cover }, { status: 409 });
    return NextResponse.json({ error: gradingCopy.needsOpenAi }, { status: 400 });
  }
  const prompt = phase === "read" ? readMarkSchemePrompt() : markStudentPrompt(sheet as Sheet);
  const result = await callEgress("/grade", {
    ciphertext: school.ciphertext,
    nonce: school.nonce,
    model,
    prompt,
    files,
  });
  const text = typeof result?.text === "string" ? result.text.trim() : "";
  const inputTokens = typeof result?.inputTokens === "number" ? result.inputTokens : null;
  const outputTokens = typeof result?.outputTokens === "number" ? result.outputTokens : null;
  if (!text || text.length > 100_000) return fail(school, phase, model, inputTokens, outputTokens);
  await recordCustomToolUse({
    userId: school.userId,
    organizationId: school.schoolId,
    connectionId: school.connectionId,
    toolId: "ai-grading",
    provider: "openai",
    model,
    inputTokens,
    outputTokens,
    status: "completed",
  });
  return NextResponse.json({ model, text, inputTokens, outputTokens });
}

async function fail(
  school: { userId: string; schoolId: string; connectionId: string },
  phase: "read" | "mark",
  model: string | null,
  inputTokens: number | null,
  outputTokens: number | null,
) {
  await setSchoolStreak(school.schoolId, true);
  await recordCustomToolUse({
    userId: school.userId,
    organizationId: school.schoolId,
    connectionId: school.connectionId,
    toolId: "ai-grading",
    provider: "openai",
    model,
    inputTokens,
    outputTokens,
    status: "failed",
  });
  const error = phase === "read" ? gradingCopy.unread : gradingCopy.unusedPass;
  return NextResponse.json({ error }, { status: 502 });
}
