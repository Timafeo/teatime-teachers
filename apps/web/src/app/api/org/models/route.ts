import { NextResponse } from "next/server";
import { rejectsRawSecret } from "../../../../lib/auth-request";
import { callEgress } from "../../../../lib/egress";
import { isServiceProvider } from "../../../../lib/providers";
import { rememberSchoolModels } from "../../../../lib/school-catalog";
import { schoolKeyFor } from "../../../../lib/school-key";
import { setSchoolStreak } from "../../../../lib/school-media";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body) || "schoolKey" in body) {
    return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  }
  const provider = typeof body.provider === "string" && isServiceProvider(body.provider) ? body.provider : "";
  if (!provider) return NextResponse.json({ error: "That key is not available." }, { status: 400 });
  const school = await schoolKeyFor(user.id, provider);
  if (!school) return NextResponse.json({ error: "The organizational key is not available." }, { status: 400 });
  const listed = await callEgress("/models", {
    ciphertext: school.ciphertext,
    nonce: school.nonce,
    provider: school.provider,
  });
  const ids = Array.isArray(listed?.ids) ? listed.ids.filter((id): id is string => typeof id === "string") : null;
  if (!ids?.length) {
    await setSchoolStreak(school.schoolId, true);
    return NextResponse.json({ error: "The organizational key could not complete that request." }, { status: 502 });
  }
  await rememberSchoolModels(school.schoolId, school.provider, ids);
  return NextResponse.json({ ids });
}
