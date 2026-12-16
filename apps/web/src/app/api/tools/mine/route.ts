import { NextResponse } from "next/server";
import { customToolReach } from "../../../../lib/account-access";
import { readToolDraft } from "../../../../lib/custom-tool-input";
import { insertCustomTool } from "../../../../lib/custom-tools";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if ((await customToolReach(user.id)) === "closed") {
    return NextResponse.json({ error: "Your school has not connected this tool to your account." }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const draft = readToolDraft(body);
  if (!draft) return NextResponse.json({ error: "That tool could not be kept." }, { status: 400 });
  const id = await insertCustomTool(user.id, draft);
  if (!id) return NextResponse.json({ error: "That tool could not be kept." }, { status: 400 });
  return NextResponse.json({ id });
}
