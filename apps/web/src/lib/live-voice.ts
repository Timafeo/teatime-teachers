import { publicPath } from "./public-path";

const LIVE_URL = "https://api.openai.com/v1/live/sessions";

type LiveEvent = {
  type?: string;
  delta?: string;
  transcript?: string;
};

export type LiveSession = {
  stop: () => void;
};

export type SpokenTurn = { role: "user" | "assistant"; text: string };

const HISTORY_MESSAGES = 128;
const HISTORY_CHARS = 24_000;
const TURN_CHARS = 2_000;

export function spokenHistory(
  messages: { authorType: string; parts: { kind: string; text: string; filename: string | null }[] }[],
): SpokenTurn[] {
  const turns: SpokenTurn[] = [];
  for (const message of messages) {
    const text = message.parts
      .map((part) => {
        if (!part.text.startsWith("data:")) return part.text;
        if (part.filename) return `File: ${part.filename}`;
        return part.kind === "image" ? "Picture." : "";
      })
      .filter(Boolean)
      .join("\n")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, TURN_CHARS);
    if (!text) continue;
    turns.push({ role: message.authorType === "assistant" ? "assistant" : "user", text });
  }
  const recent = turns.slice(-HISTORY_MESSAGES);
  let total = recent.reduce((sum, turn) => sum + turn.text.length, 0);
  let start = 0;
  while (start < recent.length && total > HISTORY_CHARS) {
    total -= recent[start]?.text.length ?? 0;
    start += 1;
  }
  return recent.slice(start);
}

function liveInput(turns: SpokenTurn[]) {
  return turns.map((turn) => ({
    type: "message",
    role: turn.role,
    content: [{ type: turn.role === "assistant" ? "output_text" : "input_text", text: turn.text }],
  }));
}

function answerSdp(payload: unknown) {
  if (!payload || typeof payload !== "object") return "";
  const body = payload as { transport?: { sdp?: unknown }; sdp?: unknown };
  if (typeof body.transport?.sdp === "string") return body.transport.sdp;
  if (typeof body.sdp === "string") return body.sdp;
  return "";
}

function waitForIce(connection: RTCPeerConnection) {
  if (connection.iceGatheringState === "complete") return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      connection.removeEventListener("icegatheringstatechange", onState);
      reject(new Error("Voice could not start."));
    }, 10000);
    function onState() {
      if (connection.iceGatheringState !== "complete") return;
      window.clearTimeout(timeout);
      connection.removeEventListener("icegatheringstatechange", onState);
      resolve();
    }
    connection.addEventListener("icegatheringstatechange", onState);
  });
}

/**
 * Open a GPT-Live session from this browser. The personal key is sent to OpenAI
 * with the session offer, and is not sent to Teatime.
 */
export async function connectOpenAiLive(options: {
  apiKey: string;
  model: string;
  instructions: string;
  history?: SpokenTurn[];
  onUserText: (text: string) => void;
  onAssistantText: (text: string) => void;
}): Promise<LiveSession> {
  let microphone: MediaStream | null = null;
  let connection: RTCPeerConnection | null = null;
  let events: RTCDataChannel | null = null;
  let audio: HTMLAudioElement | null = null;
  let userBuffer = "";
  let assistantBuffer = "";
  let closed = false;

  function flush(kind: "user" | "assistant", transcript?: string) {
    if (transcript) {
      if (kind === "user") userBuffer = transcript;
      else assistantBuffer = transcript;
    }
    const text = (kind === "user" ? userBuffer : assistantBuffer).replace(/\s+/g, " ").trim();
    if (kind === "user") userBuffer = "";
    else assistantBuffer = "";
    if (!text) return;
    if (kind === "user") options.onUserText(text);
    else options.onAssistantText(text);
  }

  function onEvent(event: LiveEvent) {
    const type = event.type ?? "";
    const delta = typeof event.delta === "string" ? event.delta : "";
    const transcript = typeof event.transcript === "string" ? event.transcript : "";
    if (type === "session.input_transcript.delta") userBuffer += delta;
    if (type === "session.output_transcript.delta") assistantBuffer += delta;
    if (type === "session.input_transcript.done" || type.endsWith("input_audio_transcription.completed")) {
      flush("user", transcript);
    }
    if (type === "session.output_transcript.done" || type.endsWith("audio_transcript.done")) {
      flush("assistant", transcript);
    }
  }

  function stop() {
    if (closed) return;
    closed = true;
    flush("user");
    flush("assistant");
    if (events && events.readyState === "open") {
      try {
        events.send(JSON.stringify({ type: "session.close" }));
      } catch {
        // The channel can already be gone.
      }
    }
    microphone?.getTracks().forEach((track) => track.stop());
    events?.close();
    connection?.close();
    if (audio) audio.srcObject = null;
  }

  try {
    microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    throw new Error("The microphone is needed for voice.");
  }

  try {
    connection = new RTCPeerConnection();
    audio = new Audio();
    audio.autoplay = true;
    connection.addEventListener("track", (event) => {
      if (!audio) return;
      audio.srcObject = new MediaStream([event.track]);
      void audio.play().catch(() => undefined);
    });
    for (const track of microphone.getAudioTracks()) connection.addTrack(track, microphone);
    events = connection.createDataChannel("oai-events");
    const started = new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error("Voice could not start.")), 12000);
      events?.addEventListener("message", (message) => {
        try {
          const event = JSON.parse(String(message.data)) as LiveEvent;
          if (event.type === "session.started") {
            window.clearTimeout(timeout);
            resolve();
          }
          onEvent(event);
        } catch {
          // A non-event message does not end the session.
        }
      });
    });
    void started.catch(() => undefined);
    const offer = await connection.createOffer();
    await connection.setLocalDescription(offer);
    await waitForIce(connection);
    const sdp = connection.localDescription?.sdp;
    if (!sdp) throw new Error("Voice could not start.");
    let response: Response;
    try {
      response = await fetch(LIVE_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          session: {
            model: options.model,
            instructions: options.instructions.slice(0, 8000),
            ...(options.history && options.history.length > 0 ? { input: liveInput(options.history) } : {}),
            audio: { output: { voice: "marin" } },
          },
          transport: { type: "webrtc", sdp },
        }),
      });
    } catch {
      throw new Error("This browser could not open a live session with that key.");
    }
    if (!response.ok) throw new Error("Voice could not start.");
    const payload = await response.json().catch(() => null);
    const answer = answerSdp(payload);
    if (!answer) throw new Error("Voice could not start.");
    await connection.setRemoteDescription({ type: "answer", sdp: answer });
    await started;
    return { stop };
  } catch (caught) {
    stop();
    throw caught instanceof Error ? caught : new Error("Voice could not start.");
  }
}

function downsample(input: Float32Array, fromRate: number, toRate: number) {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const length = Math.floor(input.length / ratio);
  const output = new Float32Array(length);
  for (let index = 0; index < length; index += 1) output[index] = input[Math.floor(index * ratio)] ?? 0;
  return output;
}

function pcmBase64(samples: Float32Array) {
  const pcm = new Int16Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index] ?? 0));
    pcm[index] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index] ?? 0);
  return btoa(binary);
}

/**
 * Open a school live session. The browser talks to egress with a one-time ticket.
 * The school key stays on the server.
 */
export async function connectSchoolLive(options: {
  provider: string;
  level: string;
  instructions: string;
  history?: SpokenTurn[];
  onUserText: (text: string) => void;
  onAssistantText: (text: string) => void;
}): Promise<LiveSession> {
  let microphone: MediaStream | null = null;
  try {
    microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    throw new Error("The microphone is needed for voice.");
  }

  let socket: WebSocket | null = null;
  let capture: AudioContext | null = null;
  let playback: AudioContext | null = null;
  let processor: ScriptProcessorNode | null = null;
  let userBuffer = "";
  let assistantBuffer = "";
  let closed = false;
  let ready = false;
  let failed = false;
  let reported = false;
  let model = "";
  const sources = new Set<AudioBufferSourceNode>();
  let nextTime = 0;

  function flush(kind: "user" | "assistant", transcript?: string) {
    if (transcript) {
      if (kind === "user") userBuffer = transcript;
      else assistantBuffer = transcript;
    }
    const text = (kind === "user" ? userBuffer : assistantBuffer).replace(/\s+/g, " ").trim();
    if (kind === "user") userBuffer = "";
    else assistantBuffer = "";
    if (!text) return;
    if (kind === "user") options.onUserText(text);
    else options.onAssistantText(text);
  }

  function report() {
    if (reported || !model || (!ready && !failed)) return;
    reported = true;
    void fetch(publicPath("/api/org/voice/result"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: options.provider, model, failed: failed || !ready }),
    }).catch(() => undefined);
  }

  function stopAudio() {
    sources.forEach((source) => {
      try {
        source.stop();
      } catch {
        // Already finished.
      }
    });
    sources.clear();
    nextTime = 0;
  }

  function play(delta: string) {
    if (!playback || !delta) return;
    const bytes = Uint8Array.from(atob(delta), (char) => char.charCodeAt(0));
    const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
    const buffer = playback.createBuffer(1, pcm.length, 24000);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < pcm.length; index += 1) channel[index] = (pcm[index] ?? 0) / 32768;
    const source = playback.createBufferSource();
    source.buffer = buffer;
    source.connect(playback.destination);
    const start = Math.max(playback.currentTime, nextTime);
    source.start(start);
    nextTime = start + buffer.duration;
    sources.add(source);
    source.onended = () => sources.delete(source);
  }

  function stop() {
    if (closed) return;
    closed = true;
    flush("user");
    flush("assistant");
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "close" }));
    }
    socket?.close();
    processor?.disconnect();
    microphone?.getTracks().forEach((track) => track.stop());
    void capture?.close();
    stopAudio();
    void playback?.close();
    report();
  }

  try {
    const response = await fetch(publicPath("/api/org/voice/session"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: options.provider,
        level: options.level,
        toolId: "chat",
        instructions: options.instructions.slice(0, 8000),
        history: options.history ?? [],
      }),
    });
    const body = (await response.json().catch(() => null)) as { ticket?: string; url?: string; model?: string; error?: string } | null;
    if (!response.ok || !body?.ticket || !body.url || !body.model) {
      throw new Error(body?.error || "Voice could not start.");
    }
    model = body.model;
    playback = new AudioContext({ sampleRate: 24000 });
    capture = new AudioContext();
    const opened = new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error("Voice could not start.")), 15000);
      socket = new WebSocket(body.url!);
      socket.addEventListener("open", () => {
        socket?.send(JSON.stringify({ type: "hello", ticket: body.ticket }));
      });
      socket.addEventListener("message", (event) => {
        const message = JSON.parse(String(event.data)) as {
          type?: string;
          delta?: string;
          text?: string;
          done?: boolean;
          message?: string;
        };
        if (message.type === "ready") {
          ready = true;
          window.clearTimeout(timeout);
          resolve();
        }
        if (message.type === "user" && message.delta) userBuffer += message.delta;
        if (message.type === "assistant" && message.delta) assistantBuffer += message.delta;
        if (message.type === "user" && message.done) flush("user", message.text);
        if (message.type === "assistant" && message.done) flush("assistant", message.text);
        if (message.type === "audio" && message.delta) play(message.delta);
        if (message.type === "interrupted") stopAudio();
        if (message.type === "error") {
          failed = true;
          if (!ready) {
            window.clearTimeout(timeout);
            reject(new Error(message.message || "Voice could not start."));
          }
        }
      });
      socket.addEventListener("error", () => {
        failed = true;
        if (!ready) {
          window.clearTimeout(timeout);
          reject(new Error("Voice could not start."));
        }
      });
      socket.addEventListener("close", () => {
        if (!ready) {
          failed = true;
          window.clearTimeout(timeout);
          reject(new Error("Voice could not start."));
          return;
        }
        report();
      });
    });
    void opened.catch(() => undefined);
    await opened;
    const input = capture.createMediaStreamSource(microphone);
    processor = capture.createScriptProcessor(4096, 1, 1);
    const mute = capture.createGain();
    mute.gain.value = 0;
    processor.onaudioprocess = (event) => {
      if (!ready || socket?.readyState !== WebSocket.OPEN) return;
      const samples = downsample(event.inputBuffer.getChannelData(0), capture?.sampleRate ?? 24000, 24000);
      socket.send(JSON.stringify({ type: "audio", audio: pcmBase64(samples) }));
    };
    input.connect(processor);
    processor.connect(mute);
    mute.connect(capture.destination);
    return {
      stop: () => {
        stop();
      },
    };
  } catch (caught) {
    stop();
    throw caught instanceof Error ? caught : new Error("Voice could not start.");
  }
}
