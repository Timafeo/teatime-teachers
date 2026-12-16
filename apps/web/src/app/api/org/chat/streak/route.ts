import { NextResponse } from "next/server";
import { loadSchoolOpenAi, setSchoolStreak } from "../../../../../lib/school-media";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const school = await loadSchoolOpenAi(body);
  if ("response" in school) return school.response;
  if (typeof body?.failed !== "boolean") return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  await setSchoolStreak(school.schoolId, body.failed);
  return NextResponse.json({ ok: true });
}
