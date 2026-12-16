import { getDb, users } from "@teatime/db";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { keyChoices } from "../../../../lib/account-access";
import { rejectsRawSecret } from "../../../../lib/auth-request";
import { parseKeyOption } from "../../../../lib/providers";
import { getCurrentUser } from "../../../../lib/session";

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body) || "schoolKey" in body) {
    return NextResponse.json({ error: "That choice could not be saved." }, { status: 400 });
  }
  const parsed = typeof body.choice === "string" ? parseKeyOption(body.choice) : null;
  if (!parsed) return NextResponse.json({ error: "Choose one of the available keys." }, { status: 400 });
  const choice = `${parsed.provider}:${parsed.source}`;
  const available = await keyChoices(user.id);
  if (!available.options.some((option) => option.id === choice)) {
    return NextResponse.json({ error: "That key is not available." }, { status: 400 });
  }
  await getDb().update(users).set({ keyChoice: choice }).where(eq(users.id, user.id));
  return NextResponse.json({ choice });
}
