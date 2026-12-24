import { publicPath } from "./public-path";
import { blankSheetFromValue, type Sheet } from "./grading-sheet";
import type { KeptPass } from "./grading-visit";
import type { MarkChoice } from "./grading-sheet";

export async function fileHash(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  const binary = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export type GradingRecord = {
  sheet: Sheet | null;
  passes: KeptPass[];
  choices: Record<string, MarkChoice>;
  passCount: number;
};

export async function readGradingRecord(schemeHash: string, workHash?: string): Promise<GradingRecord | null> {
  const query = workHash ? `?scheme=${schemeHash}&work=${workHash}` : `?scheme=${schemeHash}`;
  const response = await fetch(publicPath(`/api/grading${query}`));
  if (!response.ok) return null;
  const body = (await response.json()) as { sheet?: unknown; passes?: unknown; choices?: unknown; passCount?: unknown };
  const sheet = blankSheetFromValue(body.sheet);
  return {
    sheet,
    passes: Array.isArray(body.passes) ? (body.passes as KeptPass[]) : [],
    choices: body.choices && typeof body.choices === "object" ? (body.choices as Record<string, MarkChoice>) : {},
    passCount: typeof body.passCount === "number" ? body.passCount : 3,
  };
}

export async function saveGradingScheme(schemeHash: string, sheet: Sheet, fresh = false) {
  const response = await fetch(publicPath("/api/grading"), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fresh ? { schemeHash, sheet, fresh: true } : { schemeHash, sheet }),
  });
  return response.ok;
}

export async function saveGradingRun(
  schemeHash: string,
  workHash: string,
  passes: KeptPass[],
  choices: Record<string, MarkChoice>,
  passCount: number,
) {
  const response = await fetch(publicPath("/api/grading"), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ schemeHash, workHash, passes, choices, passCount }),
  });
  return response.ok;
}
