import { connections, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { rejectsRawSecret } from "../../../../../lib/auth-request";
import { isServiceProvider } from "../../../../../lib/providers";
import { schoolKeyFor } from "../../../../../lib/school-key";
import { recordChatUse, setSchoolStreak } from "../../../../../lib/school-media";
import { getCurrentUser } from "../../../../../lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body) || "schoolKey" in body) {
    return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  }
  const provider = typeof body.provider === "string" && isServiceProvider(body.provider) ? body.provider : "";
  const model = typeof body.model === "string" ? body.model.slice(0, 80) : "";
  const failed = body.failed === true;
  const school = provider ? await schoolKeyFor(user.id, provider) : null;
  if (!school || !model) return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  const [connection] = await getDb()
    .select({ id: connections.id })
    .from(connections)
    .where(
      and(
        eq(connections.ownerType, "organization"),
        eq(connections.ownerId, school.schoolId),
        eq(connections.custody, "school"),
        eq(connections.provider, provider),
      ),
    )
    .limit(1);
  if (connection) {
    await recordChatUse({
      userId: user.id,
      schoolId: school.schoolId,
      connectionId: connection.id,
      model,
      status: failed ? "failed" : "completed",
    });
  }
  await setSchoolStreak(school.schoolId, failed);
  return NextResponse.json({ ok: true });
}
