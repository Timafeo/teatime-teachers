import { NextResponse } from "next/server";
import { callEgress } from "../../../../../lib/egress";
import { rejectStoredTeacherFile } from "../../../../../lib/teacher-files";
import {
  fileCapability,
  loadSchoolOpenAi,
  mediaLevel,
  modelFor,
  recordChatUse,
  schoolModelIds,
  setSchoolStreak,
} from "../../../../../lib/school-media";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (body?.provider !== "openai") {
    return NextResponse.json({ error: "Pictures and files need an OpenAI key." }, { status: 400 });
  }
  const school = await loadSchoolOpenAi(body);
  if ("response" in school) return school.response;
  const level = mediaLevel(body?.level);
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, 100_000) : "";
  const files = Array.isArray(body?.files) ? body.files : [];
  if (files.length > 5) return NextResponse.json({ error: "You can attach up to five files." }, { status: 400 });
  if (!level || files.length < 1) {
    return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  }
  const clean: { filename: string; mimeType: string; dataUrl: string }[] = [];
  for (const item of files) {
    if (!item || typeof item !== "object") return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
    const file = item as { filename?: string; mimeType?: string; dataUrl?: string };
    if (!file.filename || !file.mimeType || !file.dataUrl) {
      return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
    }
    const reason = rejectStoredTeacherFile(file.filename, file.dataUrl);
    if (reason) return NextResponse.json({ error: reason }, { status: 400 });
    clean.push({ filename: file.filename, mimeType: file.mimeType, dataUrl: file.dataUrl });
  }
  const countStreak = body?.countStreak !== false;
  const toolId = body?.toolId === "chat" || body?.toolId === "report-card" || typeof body?.toolId === "string" ? body.toolId : "";
  const ids = await schoolModelIds(school);
  if (!ids) {
    if (countStreak) await setSchoolStreak(school.schoolId, true);
    return NextResponse.json({ error: "The file could not be read." }, { status: 502 });
  }
  const model = modelFor(ids, level, fileCapability());
  if (!model) {
    return NextResponse.json({ error: "That request is not available at the selected power level." }, { status: 400 });
  }
  const result = await callEgress("/read", {
    ciphertext: school.ciphertext,
    nonce: school.nonce,
    provider: "openai",
    model,
    prompt: prompt || "Use the attached files.",
    files: clean,
  });
  const text = typeof result?.text === "string" ? result.text.trim() : "";
  if (toolId === "chat") {
    await recordChatUse({
      userId: school.userId,
      schoolId: school.schoolId,
      connectionId: school.connectionId,
      model,
      status: text ? "completed" : "failed",
    });
  }
  if (countStreak) await setSchoolStreak(school.schoolId, !text);
  if (!text) return NextResponse.json({ error: "The file could not be read." }, { status: 502 });
  return NextResponse.json({ model, text });
}
