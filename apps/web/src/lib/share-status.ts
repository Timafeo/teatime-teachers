export async function connectedTunnelIds() {
  try {
    const response = await fetch("http://127.0.0.1:3002/internal/tunnels", { cache: "no-store", signal: AbortSignal.timeout(2000) });
    if (!response.ok) return new Set<string>();
    const body = (await response.json()) as { ids?: unknown };
    return new Set(Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === "string") : []);
  } catch {
    return new Set<string>();
  }
}
