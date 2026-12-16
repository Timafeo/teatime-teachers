import { capability, chooseModel } from "@teatime/client-ai";
import { NextResponse } from "next/server";
import { callEgress } from "../../../../../lib/egress";
import { fileCapability, loadSchoolOpenAi, mediaLevel, recordChatUse, schoolModelIds } from "../../../../../lib/school-media";
import { rejectStoredTeacherFile } from "../../../../../lib/teacher-files";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (body?.provider !== "openai") {
    return NextResponse.json({ error: "Pictures and files need an OpenAI key." }, { status: 400 });
  }
  const school = await loadSchoolOpenAi(body);
  if ("response" in school) return school.response;
  const level = mediaLevel(body?.level);
  const filename = typeof body?.filename === "string" ? body.filename : "";
  const excerpt = typeof body?.excerpt === "string" ? body.excerpt.slice(0, 4000) : "";
  const dataUrl = typeof body?.dataUrl === "string" ? body.dataUrl : "";
  const mimeType = typeof body?.mimeType === "string" ? body.mimeType : "";
  if (!level || !filename) return NextResponse.json({ fileLabel: "" });
  if (!excerpt) {
    const reason = rejectStoredTeacherFile(filename, dataUrl);
    if (reason || !mimeType) return NextResponse.json({ fileLabel: "" });
  }
  const ids = await schoolModelIds(school);
  const model = ids ? chooseModel(ids, level, excerpt ? capability.textGeneration : fileCapability()) : "";
  if (!ids || !model) return NextResponse.json({ fileLabel: "" });
  const result = await callEgress("/label", {
    ciphertext: school.ciphertext,
    nonce: school.nonce,
    model,
    filename,
    excerpt,
    mimeType,
    dataUrl: excerpt ? "" : dataUrl,
  });
  const fileLabel = typeof result?.fileLabel === "string" ? result.fileLabel.replace(/\s+/g, " ").trim().slice(0, 240) : "";
  await recordChatUse({
    userId: school.userId,
    schoolId: school.schoolId,
    connectionId: school.connectionId,
    model,
    status: fileLabel ? "completed" : "failed",
    inputTokens: typeof result?.inputTokens === "number" ? result.inputTokens : null,
    outputTokens: typeof result?.outputTokens === "number" ? result.outputTokens : null,
  });
  return NextResponse.json({ fileLabel });
}
