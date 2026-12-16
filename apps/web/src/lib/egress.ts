function egressRequest(path: string, body: Record<string, unknown>) {
  const auth = process.env.EGRESS_AUTH;
  if (!auth) return null;
  const origin = process.env.EGRESS_ORIGIN ?? "http://localhost:3001";
  return fetch(`${origin}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-egress-auth": auth },
    body: JSON.stringify(body),
  });
}

export async function callEgress(path: string, body: Record<string, unknown>) {
  const response = await egressRequest(path, body);
  if (!response?.ok) return null;
  return (await response.json()) as Record<string, unknown>;
}

export function openEgress(path: string, body: Record<string, unknown>) {
  return egressRequest(path, body);
}
