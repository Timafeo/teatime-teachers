import { publicPath } from "./public-path";

export async function fetchSchoolModelIds(provider: string) {
  const response = await fetch(publicPath("/api/org/models"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider }),
  });
  const body = (await response.json().catch(() => null)) as { ids?: string[]; error?: string } | null;
  if (!response.ok || !body?.ids?.length) {
    throw new Error(body?.error || "The organizational key could not complete that request.");
  }
  return body.ids;
}
