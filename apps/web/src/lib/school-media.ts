import { capability, chooseModel, type Capability, type PowerLevel } from "@teatime/client-ai";
import { connections, getDb, organizations, usageEvents } from "@teatime/db";
import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAccountAccess, keyChoices } from "./account-access";
import { rejectsRawSecret } from "./auth-request";
import { callEgress } from "./egress";
import { getCurrentUser } from "./session";

const levels = new Set<PowerLevel>(["extreme", "high", "medium", "low"]);

export function mediaText(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 12000) : "";
}

export function mediaLevel(value: unknown): PowerLevel | null {
  return levels.has(value as PowerLevel) ? (value as PowerLevel) : null;
}

export function postedImages(value: unknown): { mimeType: string; dataUrl: string }[] | "absent" | "invalid" {
  if (value == null) return "absent";
  if (!Array.isArray(value) || value.length < 1 || value.length > 5) return "invalid";
  const images: { mimeType: string; dataUrl: string }[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return "invalid";
    const dataUrl = typeof (item as { dataUrl?: unknown }).dataUrl === "string" ? (item as { dataUrl: string }).dataUrl : "";
    const mimeType = dataUrl.startsWith("data:image/jpeg") ? "image/jpeg" : dataUrl.startsWith("data:image/png") ? "image/png" : "";
    if (!mimeType || dataUrl.length > 8_000_000) return "invalid";
    images.push({ mimeType, dataUrl });
  }
  return images;
}

export async function loadSchoolOpenAi(body: Record<string, unknown> | null) {
  const user = await getCurrentUser();
  if (!user) return { response: NextResponse.json({ error: "Sign in first." }, { status: 401 }) };
  if (!body || rejectsRawSecret(body) || "schoolKey" in body) {
    return { response: NextResponse.json({ error: "That request could not be sent." }, { status: 400 }) };
  }
  if (body.provider === "grok") {
    return { response: NextResponse.json({ error: "Pictures and files need an OpenAI key." }, { status: 400 }) };
  }
  if (body.provider !== "openai") {
    return { response: NextResponse.json({ error: "That key is not available." }, { status: 400 }) };
  }
  const access = await getAccountAccess(user.id);
  const available = await keyChoices(user.id);
  if (!access?.schoolId || !available.options.some((option) => option.id === "openai:school")) {
    return { response: NextResponse.json({ error: "The organizational key is not available." }, { status: 400 }) };
  }
  const [sealed] = await getDb()
    .select({ id: connections.id, ciphertext: connections.ciphertext, nonce: connections.nonce })
    .from(connections)
    .where(
      and(
        eq(connections.ownerType, "organization"),
        eq(connections.ownerId, access.schoolId),
        eq(connections.custody, "school"),
        eq(connections.provider, "openai"),
      ),
    )
    .limit(1);
  if (!sealed) return { response: NextResponse.json({ error: "The organizational key is not available." }, { status: 400 }) };
  return {
    userId: user.id,
    schoolId: access.schoolId,
    connectionId: sealed.id,
    ciphertext: sealed.ciphertext,
    nonce: sealed.nonce,
  };
}

export async function schoolModelIds(sealed: { ciphertext: string; nonce: string }) {
  const listed = await callEgress("/models", { ciphertext: sealed.ciphertext, nonce: sealed.nonce, provider: "openai" });
  if (!listed || !Array.isArray(listed.ids)) return null;
  return listed.ids.filter((id): id is string => typeof id === "string");
}

export function modelFor(ids: string[], level: PowerLevel, needed: Capability) {
  return chooseModel(ids, level, needed);
}

export async function setSchoolStreak(schoolId: string, failed: boolean) {
  if (failed) {
    await getDb()
      .update(organizations)
      .set({ orgKeyFailStreak: sql`${organizations.orgKeyFailStreak} + 1` })
      .where(eq(organizations.id, schoolId));
    return;
  }
  await getDb().update(organizations).set({ orgKeyFailStreak: 0 }).where(eq(organizations.id, schoolId));
}

export async function recordChatUse(input: {
  userId: string;
  schoolId: string;
  connectionId: string;
  model: string | null;
  status: "completed" | "failed";
  inputTokens?: number | null;
  outputTokens?: number | null;
}) {
  await getDb().insert(usageEvents).values({
    userId: input.userId,
    organizationId: input.schoolId,
    connectionId: input.connectionId,
    toolId: "chat",
    provider: "openai",
    model: input.model,
    inputTokens: input.inputTokens ?? null,
    outputTokens: input.outputTokens ?? null,
    status: input.status,
  });
}

export function imageCapability() {
  return capability.imageGeneration;
}

export function fileCapability() {
  return capability.fileGeneration;
}

export function textCapability() {
  return capability.textGeneration;
}
