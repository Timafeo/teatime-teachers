import { NextResponse } from "next/server";
import { callEgress } from "../../../../../lib/egress";
import {
  fileCapability,
  loadSchoolOpenAi,
  mediaLevel,
  mediaText,
  modelFor,
  recordChatUse,
  schoolModelIds,
  setSchoolStreak,
} from "../../../../../lib/school-media";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const school = await loadSchoolOpenAi(body);
  if ("response" in school) return school.response;
  const level = mediaLevel(body?.level);
  const instruction = mediaText(body?.instruction);
  const context = typeof body?.context === "string" ? body.context.trim().slice(0, 100_000) : "";
  if (!level || !instruction) return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  const countStreak = body?.countStreak !== false;
  const ids = await schoolModelIds(school);
  if (!ids) {
    if (countStreak) await setSchoolStreak(school.schoolId, true);
    return NextResponse.json({ error: "The file could not be made." }, { status: 502 });
  }
  const model = modelFor(ids, level, fileCapability());
  if (!model) {
    return NextResponse.json({ error: "That request is not available at the selected power level." }, { status: 400 });
  }
  const result = await callEgress("/file", {
    ciphertext: school.ciphertext,
    nonce: school.nonce,
    provider: "openai",
    model,
    instruction,
    prompt: context || instruction,
    files: Array.isArray(body?.files) ? body.files : [],
  });
  const note = typeof result?.note === "string" ? result.note.slice(0, 2000) : "";
  const files = Array.isArray(result?.files)
    ? result.files.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const file = item as { filename?: string; mimeType?: string; dataUrl?: string };
        if (!file.filename || !file.mimeType || !file.dataUrl || file.dataUrl.length > 8_000_000) return [];
        return [{ filename: file.filename, mimeType: file.mimeType, dataUrl: file.dataUrl }];
      }).slice(0, 2)
    : [];
  const ok = Boolean(note) && files.length > 0;
  await recordChatUse({
    userId: school.userId,
    schoolId: school.schoolId,
    connectionId: school.connectionId,
    model,
    status: ok ? "completed" : "failed",
  });
  if (countStreak) await setSchoolStreak(school.schoolId, !ok);
  if (!ok) return NextResponse.json({ error: "The file could not be made." }, { status: 502 });
  return NextResponse.json({ model, note, files });
}
