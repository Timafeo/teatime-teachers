import { randomBytes } from "node:crypto";
import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";

type SpokenTurn = { role: "user" | "assistant"; text: string };

type Ticket = {
  ciphertext: string;
  nonce: string;
  model: string;
  instructions: string;
  history: SpokenTurn[];
  expires: number;
};

const tickets = new Map<string, Ticket>();
let openSealed: (ciphertext: string, nonce: string) => string | null = () => null;

export function issueVoiceTicket(body: Record<string, unknown>) {
  const ciphertext = typeof body.ciphertext === "string" ? body.ciphertext : "";
  const nonce = typeof body.nonce === "string" ? body.nonce : "";
  const model = typeof body.model === "string" ? body.model.slice(0, 80) : "";
  const instructions = typeof body.instructions === "string" ? body.instructions.slice(0, 8000) : "";
  const history = readHistory(body.history);
  if (!ciphertext || !nonce || !model) return null;
  const ticket = randomBytes(32).toString("base64url");
  tickets.set(ticket, { ciphertext, nonce, model, instructions, history, expires: Date.now() + 60_000 });
  return { ticket };
}

function readHistory(value: unknown): SpokenTurn[] {
  if (!Array.isArray(value)) return [];
  const turns: SpokenTurn[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const role = record.role === "assistant" ? "assistant" : record.role === "user" ? "user" : "";
    const text = typeof record.text === "string" ? record.text.replace(/\s+/g, " ").trim().slice(0, 2000) : "";
    if (!role || !text) continue;
    turns.push({ role, text });
    if (turns.length >= 128) break;
  }
  let total = turns.reduce((sum, turn) => sum + turn.text.length, 0);
  while (turns.length > 1 && total > 24_000) {
    total -= turns[0]?.text.length ?? 0;
    turns.shift();
  }
  return turns;
}

function liveInput(turns: SpokenTurn[]) {
  return turns.map((turn) => ({
    type: "message",
    role: turn.role,
    content: [{ type: turn.role === "assistant" ? "output_text" : "input_text", text: turn.text }],
  }));
}

function takeTicket(value: unknown) {
  const ticket = typeof value === "string" ? value : "";
  const saved = tickets.get(ticket);
  tickets.delete(ticket);
  if (!saved || saved.expires < Date.now()) return null;
  return saved;
}

function safeText(value: unknown) {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (!text || /sk-|bearer|api[_-]?key/i.test(text)) return "Voice could not start.";
  return text.slice(0, 160);
}

function sendJson(socket: WebSocket, body: Record<string, unknown>) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(body));
}

function relay(browser: WebSocket) {
  let provider: WebSocket | null = null;
  let started = false;
  let browserClosed = false;

  const helloTimer = setTimeout(() => {
    if (!provider) browser.close();
  }, 10_000);

  function closeProvider() {
    if (!provider) return;
    const socket = provider;
    provider = null;
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "session.close" }));
      setTimeout(() => socket.close(), 500);
    } else {
      socket.close();
    }
  }

  browser.on("message", (data) => {
    let message: Record<string, unknown>;
    try {
      message = JSON.parse(data.toString()) as Record<string, unknown>;
    } catch {
      return;
    }
    if (!provider) {
      clearTimeout(helloTimer);
      const saved = message.type === "hello" ? takeTicket(message.ticket) : null;
      const key = saved ? openSealed(saved.ciphertext, saved.nonce) : null;
      if (!saved || !key) {
        sendJson(browser, { type: "error", message: "Voice could not start." });
        browser.close();
        return;
      }
      provider = new WebSocket("wss://api.openai.com/v1/live/sessions", {
        headers: { Authorization: `Bearer ${key}` },
      });
      provider.on("open", () => {
        provider?.send(
          JSON.stringify({
            type: "session.start",
            event_id: "event_start",
            session: {
              model: saved.model,
              instructions: saved.instructions || "You are a teacher's assistant. Keep spoken replies short.",
              ...(saved.history.length > 0 ? { input: liveInput(saved.history) } : {}),
              audio: {
                format: { type: "audio/pcm", rate: 24000 },
                output: { voice: "marin" },
              },
            },
          }),
        );
      });
      provider.on("message", (payload) => {
        let event: Record<string, unknown>;
        try {
          event = JSON.parse(payload.toString()) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = typeof event.type === "string" ? event.type : "";
        if (type === "session.started") {
          started = true;
          sendJson(browser, { type: "ready" });
          return;
        }
        if (type === "session.input_transcript.delta") sendJson(browser, { type: "user", delta: event.delta ?? "" });
        if (type === "session.input_transcript.done") sendJson(browser, { type: "user", done: true, text: event.transcript ?? "" });
        if (type === "session.output_transcript.delta") sendJson(browser, { type: "assistant", delta: event.delta ?? "" });
        if (type === "session.output_transcript.done") {
          sendJson(browser, { type: "assistant", done: true, text: event.transcript ?? "" });
        }
        if (type === "session.output_audio.delta" && typeof event.delta === "string") {
          sendJson(browser, { type: "audio", delta: event.delta });
        }
        if (type.includes("interrupt") || type.endsWith("speech_started")) sendJson(browser, { type: "interrupted" });
        if (type === "error") {
          const detail = event.error && typeof event.error === "object" ? (event.error as { message?: unknown }).message : "";
          console.error("live voice:", safeText(detail));
          sendJson(browser, { type: "error", message: "Voice could not start." });
          browser.close();
        }
      });
      provider.on("close", () => {
        if (!browserClosed) sendJson(browser, { type: "closed", started });
        browser.close();
      });
      provider.on("error", () => {
        console.error("live voice: provider socket failed");
        sendJson(browser, { type: "error", message: "Voice could not start." });
        browser.close();
      });
      return;
    }
    if (!started) return;
    if (message.type === "audio" && typeof message.audio === "string") {
      provider.send(JSON.stringify({ type: "session.input_audio.append", audio: message.audio }));
    }
    if (message.type === "close") closeProvider();
  });

  browser.on("close", () => {
    browserClosed = true;
    clearTimeout(helloTimer);
    closeProvider();
  });
  browser.on("error", () => browser.close());
}

export function attachVoice(server: Server, open: (ciphertext: string, nonce: string) => string | null) {
  openSealed = open;
  const sockets = new WebSocketServer({ noServer: true });
  server.on("upgrade", (request, socket, head) => {
    const path = (request.url ?? "").split("?")[0];
    if (path !== "/voice") {
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(request, socket, head, (browser) => relay(browser));
  });
}
