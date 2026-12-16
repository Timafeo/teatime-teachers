import { capability, chooseModel } from "@teatime/client-ai";
import { NextResponse } from "next/server";
import { callEgress } from "../../../../../lib/egress";
import { loadSchoolOpenAi, mediaLevel, mediaText, recordChatUse, schoolModelIds } from "../../../../../lib/school-media";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (body?.provider !== "openai") {
    return NextResponse.json({ error: "Pictures and files need an OpenAI key." }, { status: 400 });
  }
  const school = await loadSchoolOpenAi(body);
  if ("response" in school) return school.response;
  const level = mediaLevel(body?.level);
  const prompt = mediaText(body?.prompt);
  const posted = Array.isArray(body?.files) ? body.files : [];
  const files = posted
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as { id?: unknown; filename?: unknown; label?: unknown };
      if (typeof row.id !== "string" || typeof row.filename !== "string") return null;
      if ("dataUrl" in row) return null;
      return { id: row.id, filename: row.filename.slice(0, 80), label: typeof row.label === "string" ? row.label.slice(0, 240) : "" };
    })
    .filter((item): item is { id: string; filename: string; label: string } => Boolean(item))
    .slice(0, 20);
  if (!level || files.length === 0) return NextResponse.json({ ids: [] });
  const ids = await schoolModelIds(school);
  const model = ids ? chooseModel(ids, level, capability.textGeneration) : "";
  if (!ids || !model) return NextResponse.json({ ids: [] });
  const allowed = new Set(files.map((file) => file.id));
  const result = await callEgress("/choose", {
    ciphertext: school.ciphertext,
    nonce: school.nonce,
    model,
    prompt,
    files,
  });
  const chosen = Array.isArray(result?.ids) ? result.ids.filter((id): id is string => typeof id === "string" && allowed.has(id)) : [];
  await recordChatUse({
    userId: school.userId,
    schoolId: school.schoolId,
    connectionId: school.connectionId,
    model,
    status: result ? "completed" : "failed",
    inputTokens: typeof result?.inputTokens === "number" ? result.inputTokens : null,
    outputTokens: typeof result?.outputTokens === "number" ? result.outputTokens : null,
  });
  return NextResponse.json({ ids: chosen });
}
