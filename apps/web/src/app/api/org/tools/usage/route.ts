import { connections, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { isUuid } from "../../../../../lib/chat-input";
import { recordCustomToolUse } from "../../../../../lib/custom-tools";
import { isServiceProvider } from "../../../../../lib/providers";
import { getCurrentUser } from "../../../../../lib/session";
import { packagedWorkflows } from "../../../../../lib/tool-steps";

const hidden = [
  "apiKey",
  "password",
  "vaultSecret",
  "schoolKey",
  "prompt",
  "messages",
  "instructions",
  "answers",
  "output",
  "steps",
  "schema",
  "workflow",
  "markScheme",
  "studentWork",
  "sheet",
  "passes",
];

function count(value: unknown) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 2_000_000) return undefined;
  return value;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || hidden.some((key) => key in body)) return NextResponse.json({ error: "That use could not be counted." }, { status: 400 });
  const toolId = typeof body.toolId === "string" ? body.toolId : "";
  if (!packagedWorkflows[toolId] && toolId !== "ai-grading") {
    return NextResponse.json({ error: "That use could not be counted." }, { status: 400 });
  }
  if (!isServiceProvider(String(body.provider ?? ""))) return NextResponse.json({ error: "That use could not be counted." }, { status: 400 });
  const model = typeof body.model === "string" && /^[A-Za-z0-9._:-]{1,80}$/.test(body.model) ? body.model : null;
  const inputTokens = count(body.inputTokens);
  const outputTokens = count(body.outputTokens);
  const status = body.status === "failed" ? "failed" : body.status === "completed" ? "completed" : null;
  if (inputTokens === undefined || outputTokens === undefined || !status) {
    return NextResponse.json({ error: "That use could not be counted." }, { status: 400 });
  }
  let connectionId: string | null = null;
  if (typeof body.connectionId === "string" && isUuid(body.connectionId)) {
    const [owned] = await getDb()
      .select({ id: connections.id })
      .from(connections)
      .where(and(eq(connections.id, body.connectionId), eq(connections.ownerId, user.id), eq(connections.ownerType, "user")))
      .limit(1);
    connectionId = owned?.id ?? null;
  }
  await recordCustomToolUse({
    userId: user.id,
    organizationId: null,
    toolId,
    connectionId,
    provider: String(body.provider),
    model,
    inputTokens,
    outputTokens,
    status,
  });
  return NextResponse.json({ ok: true });
}
