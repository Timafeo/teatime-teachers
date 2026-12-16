import { NextResponse } from "next/server";
import { customToolReach } from "../../../../../lib/account-access";
import { isUuid } from "../../../../../lib/chat-input";
import { readToolDraft, readToolName } from "../../../../../lib/custom-tool-input";
import { deleteCustomTool, replaceCustomTool, renameCustomTool, setCustomToolColor } from "../../../../../lib/custom-tools";
import { getCurrentUser } from "../../../../../lib/session";

export async function PATCH(request: Request, context: { params: Promise<{ toolId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if ((await customToolReach(user.id)) === "closed") {
    return NextResponse.json({ error: "Your school has not connected this tool to your account." }, { status: 403 });
  }
  const { toolId } = await context.params;
  if (!isUuid(toolId)) return NextResponse.json({ error: "That tool could not be changed." }, { status: 400 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "That tool could not be changed." }, { status: 400 });
  const intent = String((body as { intent?: unknown }).intent ?? "");
  if (intent === "rename") {
    const name = readToolName(body);
    if (!name) return NextResponse.json({ error: "A tool needs a name." }, { status: 400 });
    const saved = await renameCustomTool(user.id, toolId, name);
    if (!saved) return NextResponse.json({ error: "That tool could not be changed." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }
  if (intent === "color") {
    const color = String((body as { color?: unknown }).color ?? "");
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return NextResponse.json({ error: "That color could not be saved." }, { status: 400 });
    const saved = await setCustomToolColor(user.id, toolId, color.toLowerCase());
    if (!saved) return NextResponse.json({ error: "That tool could not be changed." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }
  if (intent !== "replace") return NextResponse.json({ error: "That tool could not be changed." }, { status: 400 });
  const draft = readToolDraft(body);
  if (!draft) return NextResponse.json({ error: "That tool could not be changed." }, { status: 400 });
  const saved = await replaceCustomTool(user.id, toolId, draft);
  if (!saved) return NextResponse.json({ error: "That tool could not be changed." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: { params: Promise<{ toolId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if ((await customToolReach(user.id)) === "closed") {
    return NextResponse.json({ error: "Your school has not connected this tool to your account." }, { status: 403 });
  }
  const { toolId } = await context.params;
  if (!isUuid(toolId)) return NextResponse.json({ error: "That tool could not be removed." }, { status: 400 });
  const removed = await deleteCustomTool(user.id, toolId);
  if (!removed) return NextResponse.json({ error: "That tool could not be removed." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
