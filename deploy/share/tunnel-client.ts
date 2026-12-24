import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { logShare, type TunnelRequest, type TunnelResponse } from "./protocol.ts";

const require = createRequire(import.meta.url);
const WebSocket = require("/opt/teatime/share/node_modules/ws") as typeof import("ws");

const CREDENTIAL_PATH = "/var/lib/teatime/installation.json";
const NAME_PATH = "/var/lib/teatime/public-share.json";
const origin = (process.env.CENTRAL_ORIGIN || "https://temp.teatimeteachers.com").replace(/\/$/, "");
const sharePort = process.env.SHARE_PORT || "3003";

type Credential = { id: string; credential: string };

async function loadCredential(): Promise<Credential | null> {
  try {
    const stored = JSON.parse(await readFile(CREDENTIAL_PATH, "utf8")) as Credential;
    if (typeof stored.id === "string" && typeof stored.credential === "string") return stored;
  } catch {
    return null;
  }
  return null;
}

async function publicName() {
  try {
    const stored = JSON.parse(await readFile(NAME_PATH, "utf8")) as { publicName?: unknown };
    return typeof stored.publicName === "string" ? stored.publicName : "";
  } catch {
    return "";
  }
}

function hopHeaders(headers: Record<string, string>) {
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    if (["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailers", "transfer-encoding", "upgrade", "host", "accept-encoding"].includes(lower)) {
      continue;
    }
    next[key] = value;
  }
  return next;
}

async function forward(request: TunnelRequest): Promise<TunnelResponse> {
  const name = await publicName();
  if (!name) {
    return { type: "http-result", id: request.id, status: 503, headers: { "content-type": "text/plain; charset=utf-8" }, body: Buffer.from("That school is not available.").toString("base64") };
  }
  const target = `http://127.0.0.1:${sharePort}${request.path}`;
  const response = await fetch(target, {
    method: request.method,
    headers: hopHeaders(request.headers),
    body: request.method === "GET" || request.method === "HEAD" ? undefined : Buffer.from(request.body, "base64"),
    redirect: "manual",
  });
  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower === "transfer-encoding" || lower === "content-encoding" || lower === "content-length") return;
    headers[key] = value;
  });
  const body = Buffer.from(await response.arrayBuffer()).toString("base64");
  logShare("tunnel", `Forwarded ${response.status}`);
  return { type: "http-result", id: request.id, status: response.status, headers, body };
}

async function connect() {
  const auth = await loadCredential();
  if (!auth) {
    logShare("tunnel", "Waiting for installation credential");
    return;
  }
  const url = `${origin.replace(/^http/, "ws")}/api/installations/tunnel`;
  const socket = new WebSocket(url, {
    headers: {
      Authorization: `Bearer ${auth.credential}`,
      "X-Teatime-Installation": auth.id,
    },
  });

  await new Promise<void>((resolve) => {
    socket.on("open", () => logShare("tunnel", `Connected as ${auth.id}`));
    socket.on("message", (data) => {
      void (async () => {
        try {
          const request = JSON.parse(String(data)) as TunnelRequest;
          if (request.type !== "http" || typeof request.id !== "string") return;
          const result = await forward(request);
          socket.send(JSON.stringify(result));
        } catch (error) {
          const text = error instanceof Error ? error.message : String(error);
          logShare("tunnel", text.replace(/\s+/g, " ").trim().slice(0, 200));
        }
      })();
    });
    socket.on("close", () => {
      logShare("tunnel", "Disconnected");
      resolve();
    });
    socket.on("error", () => {
      logShare("tunnel", "Connection failed");
    });
  });
}

async function loop() {
  for (;;) {
    try {
      await connect();
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      logShare("tunnel", text.replace(/\s+/g, " ").trim().slice(0, 200));
    }
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
}

loop().catch((error) => {
  console.error(error);
  process.exit(1);
});
