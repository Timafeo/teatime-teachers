import { isPowerLevel } from "@teatime/client-ai";
import { getDb, organizations } from "@teatime/db";
import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { customToolsOpen } from "../../../../../lib/account-access";
import { rejectsRawSecret } from "../../../../../lib/auth-request";
import { isUuid } from "../../../../../lib/chat-input";
import { customToolForOwner } from "../../../../../lib/custom-tools";
import { callEgress } from "../../../../../lib/egress";
import { isServiceProvider } from "../../../../../lib/providers";
import { openSchoolWorkflow } from "../../../../../lib/run-tool-steps";
import { schoolKeyFor } from "../../../../../lib/school-key";
import { getCurrentUser } from "../../../../../lib/session";
import { customWorkflow } from "../../../../../lib/tool-steps";

const banned = ["prompt", "messages", "instructions", "steps", "schema", "workflow", "output", "apiKey", "password", "vaultSecret", "schoolKey"];

function readAnswers(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const answers: Record<string, string> = {};
  for (const [key, item] of Object.entries(value)) {
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(key) || typeof item !== "string") return null;
    answers[key] = item;
  }
  return answers;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!(await customToolsOpen(user.id))) {
    return NextResponse.json({ error: "Your school has not connected this tool to your account." }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body) || banned.some((key) => key in body)) {
    return NextResponse.json({ error: "The result could not be written." }, { status: 400 });
  }
  const toolId = typeof body.toolId === "string" ? body.toolId : "";
  const provider = typeof body.provider === "string" && isServiceProvider(body.provider) ? body.provider : "";
  const level = typeof body.level === "string" && isPowerLevel(body.level) ? body.level : null;
  const answers = readAnswers(body.answers);
  if (!isUuid(toolId) || !provider || !level || !answers) {
    return NextResponse.json({ error: "The result could not be written." }, { status: 400 });
  }
  const tool = await customToolForOwner(user.id, toolId);
  if (!tool) return NextResponse.json({ error: "The result could not be written." }, { status: 400 });
  const school = await schoolKeyFor(user.id, provider);
  if (!school) return NextResponse.json({ error: "The organizational key is not available." }, { status: 400 });
  const listed = await callEgress("/models", { ciphertext: school.ciphertext, nonce: school.nonce, provider });
  const modelIds = Array.isArray(listed?.ids) ? listed.ids.filter((id): id is string => typeof id === "string") : null;
  if (!modelIds) {
    await getDb()
      .update(organizations)
      .set({ orgKeyFailStreak: sql`${organizations.orgKeyFailStreak} + 1` })
      .where(eq(organizations.id, school.schoolId));
    return NextResponse.json({ error: "The organizational key could not complete that request." }, { status: 502 });
  }
  return openSchoolWorkflow({
    workflow: customWorkflow(tool.instructions, tool.fields),
    toolId: `custom:${tool.id}`,
    answers,
    level,
    provider,
    modelIds,
    schoolId: school.schoolId,
    userId: user.id,
    ciphertext: school.ciphertext,
    nonce: school.nonce,
  });
}
