import { preferEditModel } from "@teatime/client-ai";
import { NextResponse } from "next/server";
import { callEgress } from "../../../../../lib/egress";
import {
  imageCapability,
  loadSchoolOpenAi,
  mediaLevel,
  mediaText,
  modelFor,
  postedImages,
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
  const context = mediaText(body?.context);
  const images = postedImages(body?.images);
  if (!level || !instruction || images === "invalid") {
    return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  }
  const editing = images !== "absent";
  const countStreak = body?.countStreak !== false;
  const ids = await schoolModelIds(school);
  if (!ids) {
    if (countStreak) await setSchoolStreak(school.schoolId, true);
    return NextResponse.json({ error: editing ? "The picture could not be changed." : "The picture could not be made." }, { status: 502 });
  }
  const model = editing ? preferEditModel(ids, level) : modelFor(ids, level, imageCapability());
  if (!model) {
    return NextResponse.json({ error: "That request is not available at the selected power level." }, { status: 400 });
  }
  const prompt = editing
    ? instruction
    : [context, `Create this picture:\n${instruction}`].filter(Boolean).join("\n\n").slice(-12000);
  const result = await callEgress("/image", {
    ciphertext: school.ciphertext,
    nonce: school.nonce,
    provider: "openai",
    model,
    prompt,
    ...(editing ? { images } : {}),
  });
  const dataUrl = typeof result?.dataUrl === "string" ? result.dataUrl : "";
  const ok =
    (dataUrl.startsWith("data:image/png;base64,") || dataUrl.startsWith("data:image/jpeg;base64,")) && dataUrl.length <= 8_000_000;
  await recordChatUse({
    userId: school.userId,
    schoolId: school.schoolId,
    connectionId: school.connectionId,
    model,
    status: ok ? "completed" : "failed",
  });
  if (countStreak) await setSchoolStreak(school.schoolId, !ok);
  if (!ok) {
    return NextResponse.json({ error: editing ? "The picture could not be changed." : "The picture could not be made." }, { status: 502 });
  }
  return NextResponse.json({ model, dataUrl });
}
