import { connections, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { customToolReach } from "../../../../../../lib/account-access";
import { isUuid } from "../../../../../../lib/chat-input";
import { customToolForOwner, recordCustomToolUse } from "../../../../../../lib/custom-tools";
import { isServiceProvider } from "../../../../../../lib/providers";
import { getCurrentUser } from "../../../../../../lib/session";

const hidden = ["apiKey", "password", "vaultSecret", "schoolKey", "instructions", "prompt", "output", "fields", "reply", "explanation", "answers", "messages", "steps"];

function count(value: unknown) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 2_000_000) return undefined;
  return value;
}

export async function POST(request: Request, context: { params: Promise<{ toolId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { toolId } = await context.params;
  if (!isUuid(toolId)) return NextResponse.json({ error: "That use could not be counted." }, { status: 400 });
  if ((await customToolReach(user.id)) === "closed") return NextResponse.json({ error: "That use could not be counted." }, { status: 403 });
  const tool = await customToolForOwner(user.id, toolId);
  if (!tool) return NextResponse.json({ error: "That use could not be counted." }, { status: 404 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "That use could not be counted." }, { status: 400 });
  const record = body as Record<string, unknown>;
  if (hidden.some((key) => key in record)) return NextResponse.json({ error: "That use could not be counted." }, { status: 400 });
  if (!isServiceProvider(String(record.provider ?? ""))) return NextResponse.json({ error: "That use could not be counted." }, { status: 400 });
  const model = typeof record.model === "string" && /^[A-Za-z0-9._:-]{1,80}$/.test(record.model) ? record.model : null;
  const inputTokens = count(record.inputTokens);
  const outputTokens = count(record.outputTokens);
  const status = record.status === "failed" ? "failed" : record.status === "completed" || record.status === undefined ? "completed" : null;
  if (inputTokens === undefined || outputTokens === undefined || !status) return NextResponse.json({ error: "That use could not be counted." }, { status: 400 });
  let connectionId: string | null = null;
  if (typeof record.connectionId === "string" && isUuid(record.connectionId)) {
    const [owned] = await getDb()
      .select({ id: connections.id })
      .from(connections)
      .where(and(eq(connections.id, record.connectionId), eq(connections.ownerId, user.id), eq(connections.ownerType, "user")))
      .limit(1);
    connectionId = owned?.id ?? null;
  }
  await recordCustomToolUse({
    userId: user.id,
    organizationId: null,
    toolId: `custom:${toolId}`,
    connectionId,
    provider: String(record.provider),
    model,
    inputTokens,
    outputTokens,
    status,
  });
  return NextResponse.json({ ok: true });
}
