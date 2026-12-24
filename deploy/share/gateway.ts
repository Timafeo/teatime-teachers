import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createRequire } from "node:module";
import { logShare, type TunnelRequest, type TunnelResponse } from "./protocol.ts";

const require = createRequire(import.meta.url);
const { WebSocketServer } = require("/opt/teatime/share/node_modules/ws") as typeof import("ws");
const postgres = require("/opt/teatime/share/node_modules/postgres") as typeof import("postgres");

const PORT = Number(process.env.SHARE_GATEWAY_PORT || "3002");
const MISSED_REPORT_MS = 5 * 60 * 1000;
const NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const sql = postgres(process.env.DATABASE_URL || "", { max: 4 });

type Tunnel = {
  id: string;
  socket: import("ws").WebSocket;
  pending: Map<string, { resolve: (value: TunnelResponse) => void; timer: NodeJS.Timeout }>;
};

const tunnels = new Map<string, Tunnel>();

function hashCredential(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function credentialsMatch(plain: string, hash: string) {
  const left = Buffer.from(hashCredential(plain), "hex");
  const right = Buffer.from(hash, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

function page(title: string, body: string) {
  return `<!doctype html><html lang="en"><body><main><h1>${title}</h1><p>${body}</p></main></body></html>`;
}

function sendHtml(res: ServerResponse, status: number, title: string, body: string) {
  const html = page(title, body);
  res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  res.end(html);
}

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 25 * 1024 * 1024) throw new Error("too large");
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

function requestHeaders(req: IncomingMessage) {
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (!value || key.toLowerCase() === "host") continue;
    headers[key] = Array.isArray(value) ? value.join(", ") : value;
  }
  return headers;
}

async function installationAuth(id: string, token: string) {
  if (!id || !token) return null;
  const rows = await sql<{ id: string; credential_hash: string; revoked_at: Date | null }[]>`
    SELECT id, credential_hash, revoked_at FROM local_installations WHERE id = ${id} LIMIT 1
  `;
  const row = rows[0];
  if (!row || row.revoked_at || !credentialsMatch(token, row.credential_hash)) return null;
  return row;
}

async function namedInstallation(name: string) {
  const rows = await sql<
    {
      id: string;
      public_name: string | null;
      received_at: Date | null;
      app_health: string | null;
    }[]
  >`
    SELECT i.id, i.public_name, r.received_at, r.app_health
    FROM local_installations i
    LEFT JOIN local_installation_reports r ON r.installation_id = i.id
    WHERE i.public_name = ${name} AND i.revoked_at IS NULL
    LIMIT 1
  `;
  return rows[0] ?? null;
}

function serving(row: { id: string; received_at: Date | null; app_health: string | null }) {
  const recent = Boolean(row.received_at && Date.now() - new Date(row.received_at).getTime() <= MISSED_REPORT_MS);
  return recent && row.app_health === "healthy" && tunnels.has(row.id);
}

function askTunnel(tunnel: Tunnel, request: TunnelRequest) {
  return new Promise<TunnelResponse>((resolve, reject) => {
    const timer = setTimeout(() => {
      tunnel.pending.delete(request.id);
      reject(new Error("timeout"));
    }, 30000);
    tunnel.pending.set(request.id, { resolve, timer });
    tunnel.socket.send(JSON.stringify(request));
  });
}

async function handleVisitor(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || "/", "https://school.teatimeteachers.com");
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length === 0) {
    sendHtml(res, 404, "School name required", "A school name is required.");
    return;
  }
  const name = parts[0].toLowerCase();
  if (!NAME.test(name)) {
    sendHtml(res, 404, "School not available", "That school is not available.");
    return;
  }
  const row = await namedInstallation(name);
  if (!row || !serving(row)) {
    sendHtml(res, 503, "School not available", "That school is not available.");
    logShare("gateway", `Paused or unknown ${name}`);
    return;
  }
  const tunnel = tunnels.get(row.id);
  if (!tunnel) {
    sendHtml(res, 503, "School not available", "That school is not available.");
    return;
  }
  const body = await readBody(req);
  const result = await askTunnel(tunnel, {
    type: "http",
    id: randomUUID(),
    method: req.method || "GET",
    path: `${url.pathname}${url.search}`,
    headers: requestHeaders(req),
    body: body.toString("base64"),
  });
  const headers = { ...result.headers };
  delete headers["transfer-encoding"];
  delete headers["content-encoding"];
  delete headers["content-length"];
  res.writeHead(result.status, headers);
  res.end(Buffer.from(result.body, "base64"));
  logShare("gateway", `Forwarded ${result.status}`);
}

const server = createServer((req, res) => {
  void (async () => {
    try {
      const host = String(req.headers.host || "");
      const url = req.url || "/";
      if (url.startsWith("/internal/tunnels") && (req.socket.remoteAddress === "127.0.0.1" || req.socket.remoteAddress === "::1" || req.socket.remoteAddress === "::ffff:127.0.0.1")) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ids: [...tunnels.keys()] }));
        return;
      }
      if (host.startsWith("school.teatimeteachers.com") || process.env.SHARE_GATEWAY_ALLOW_ANY_HOST === "1") {
        await handleVisitor(req, res);
        return;
      }
      sendHtml(res, 404, "Not found", "Not found.");
    } catch {
      sendHtml(res, 503, "School not available", "That school is not available.");
    }
  })();
});

const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  void (async () => {
    try {
      const url = new URL(req.url || "/", "http://localhost");
      if (url.pathname !== "/api/installations/tunnel") {
        socket.destroy();
        return;
      }
      const id = String(req.headers["x-teatime-installation"] || "");
      const header = String(req.headers.authorization || "");
      const token = header.startsWith("Bearer ") ? header.slice(7) : "";
      const installation = await installationAuth(id, token);
      if (!installation) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        const previous = tunnels.get(installation.id);
        previous?.socket.close();
        const tunnel: Tunnel = { id: installation.id, socket: ws, pending: new Map() };
        tunnels.set(installation.id, tunnel);
        logShare("gateway", `Tunnel connected ${installation.id}`);
        ws.on("message", (data) => {
          try {
            const message = JSON.parse(String(data)) as TunnelResponse;
            if (message.type !== "http-result") return;
            const pending = tunnel.pending.get(message.id);
            if (!pending) return;
            clearTimeout(pending.timer);
            tunnel.pending.delete(message.id);
            pending.resolve(message);
          } catch {
            // Ignore malformed tunnel replies. Bodies are not logged.
          }
        });
        ws.on("close", () => {
          if (tunnels.get(installation.id)?.socket === ws) tunnels.delete(installation.id);
          logShare("gateway", `Tunnel disconnected ${installation.id}`);
        });
      });
    } catch {
      socket.destroy();
    }
  })();
});

server.listen(PORT, "0.0.0.0", () => {
  logShare("gateway", `Listening on ${PORT}`);
});
