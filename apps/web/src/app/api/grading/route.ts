import { getDb, gradingRuns, gradingSchemes } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { rejectsRawSecret } from "../../../lib/auth-request";
import {
  blankSheetFromValue,
  filledSheet,
  itemAt,
  type MarkChoice,
  type Sheet,
} from "../../../lib/grading-sheet";
import { getCurrentUser } from "../../../lib/session";

const banned = ["apiKey", "password", "vaultSecret", "schoolKey", "dataUrl", "filename", "markScheme", "studentWork", "prompt", "pdf"];

function isHash(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

function readPasses(value: unknown, blank: Sheet) {
  if (!Array.isArray(value) || value.length > 20) return null;
  const passes: { sheet: Sheet; model: string }[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const row = item as { sheet?: unknown; model?: unknown };
    if (typeof row.model !== "string" || !/^[A-Za-z0-9._:-]{1,80}$/.test(row.model)) return null;
    const filled = filledSheet(JSON.stringify(row.sheet ?? null), blank);
    if (!filled) return null;
    passes.push({ sheet: filled, model: row.model });
  }
  return passes;
}

function readChoices(value: unknown, blank: Sheet, passCount: number) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const choices: Record<string, MarkChoice> = {};
  for (const [path, choice] of Object.entries(value)) {
    const item = itemAt(blank, path);
    if (!item || !choice || typeof choice !== "object") return null;
    if (item.sub_questions?.length) continue;
    const row = choice as { source?: unknown; index?: unknown; score?: unknown; justification?: unknown };
    if (row.source === "pass" && Number.isInteger(row.index) && Number(row.index) >= 0 && Number(row.index) < passCount) {
      choices[path] = { source: "pass", index: Number(row.index) };
      continue;
    }
    if (row.source !== "written" || typeof row.score !== "number" || !Number.isFinite(row.score)) return null;
    if (row.score < 0 || row.score > item.max_score) return null;
    if (typeof row.justification !== "string" || row.justification.trim().length > 2000) return null;
    choices[path] = { source: "written", score: row.score, justification: row.justification.trim() };
  }
  return choices;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const url = new URL(request.url);
  const schemeHash = url.searchParams.get("scheme");
  const workHash = url.searchParams.get("work");
  if (!isHash(schemeHash)) return NextResponse.json({ error: "That record could not be read." }, { status: 400 });
  const [scheme] = await getDb()
    .select({ sheet: gradingSchemes.sheet })
    .from(gradingSchemes)
    .where(and(eq(gradingSchemes.userId, user.id), eq(gradingSchemes.schemeHash, schemeHash)))
    .limit(1);
  const sheet = blankSheetFromValue(scheme?.sheet);
  if (!workHash) return NextResponse.json({ sheet });
  if (!isHash(workHash) || !sheet) return NextResponse.json({ sheet, passes: [], choices: {}, passCount: 3 });
  const [run] = await getDb()
    .select({ passes: gradingRuns.passes, choices: gradingRuns.choices, passCount: gradingRuns.passCount })
    .from(gradingRuns)
    .where(and(eq(gradingRuns.userId, user.id), eq(gradingRuns.schemeHash, schemeHash), eq(gradingRuns.workHash, workHash)))
    .limit(1);
  return NextResponse.json({
    sheet,
    passes: readPasses(run?.passes, sheet) ?? [],
    choices: readChoices(run?.choices, sheet, Array.isArray(run?.passes) ? run.passes.length : 0) ?? {},
    passCount: run?.passCount && run.passCount >= 1 && run.passCount <= 5 ? run.passCount : 3,
  });
}

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || rejectsRawSecret(body) || banned.some((key) => key in body)) {
    return NextResponse.json({ error: "That record could not be saved." }, { status: 400 });
  }
  const schemeHash = body.schemeHash;
  if (!isHash(schemeHash)) return NextResponse.json({ error: "That record could not be saved." }, { status: 400 });
  const database = getDb();
  if (!("workHash" in body)) {
    const sheet = blankSheetFromValue(body.sheet);
    if (!sheet) return NextResponse.json({ error: "That record could not be saved." }, { status: 400 });
    await database
      .insert(gradingSchemes)
      .values({ userId: user.id, schemeHash, sheet })
      .onConflictDoUpdate({ target: [gradingSchemes.userId, gradingSchemes.schemeHash], set: { sheet } });
    if (body.fresh === true) {
      await database.delete(gradingRuns).where(and(eq(gradingRuns.userId, user.id), eq(gradingRuns.schemeHash, schemeHash)));
    }
    return NextResponse.json({ ok: true });
  }
  const workHash = body.workHash;
  if (!isHash(workHash)) return NextResponse.json({ error: "That record could not be saved." }, { status: 400 });
  const [scheme] = await database
    .select({ sheet: gradingSchemes.sheet })
    .from(gradingSchemes)
    .where(and(eq(gradingSchemes.userId, user.id), eq(gradingSchemes.schemeHash, schemeHash)))
    .limit(1);
  const blank = blankSheetFromValue(scheme?.sheet);
  const passes = blank ? readPasses(body.passes, blank) : null;
  const choices = blank && passes ? readChoices(body.choices ?? {}, blank, passes.length) : null;
  const passCount = body.passCount;
  if (!blank || !passes || !choices || typeof passCount !== "number" || passCount < 1 || passCount > 5) {
    return NextResponse.json({ error: "That record could not be saved." }, { status: 400 });
  }
  await database
    .insert(gradingRuns)
    .values({ userId: user.id, schemeHash, workHash, passes, choices, passCount, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: [gradingRuns.userId, gradingRuns.schemeHash, gradingRuns.workHash],
      set: { passes, choices, passCount, updatedAt: new Date() },
    });
  return NextResponse.json({ ok: true });
}
