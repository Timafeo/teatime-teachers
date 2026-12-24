import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const CREDENTIAL_PATH = "/var/lib/teatime/installation.json";
const SHARE_PATH = "/var/lib/teatime/public-share.json";
const VERSION_PATH = "/opt/teatime/version";
const origin = (process.env.CENTRAL_ORIGIN || "https://temp.teatimeteachers.com").replace(/\/$/, "");
const intervalMs = Number(process.env.HEARTBEAT_INTERVAL_SECONDS ?? "60") * 1000;
const label = (process.env.APP_ORIGIN || "Local school").replace(/\s+/g, " ").trim().slice(0, 80) || "Local school";

async function installedVersion() {
  try {
    const text = (await readFile(VERSION_PATH, "utf8")).trim();
    if (text) return text;
  } catch {
    // The image may have been started with an older environment list.
  }
  return (process.env.TEATIME_GIT_SHA || "unknown").trim() || "unknown";
}

type Credential = {
  id: string;
  credential: string;
  appVersion?: string;
  lastSuccessfulUpdateAt?: string | null;
};

function log(message: string) {
  console.log(`${new Date().toISOString()} reporter ${message}`);
}

function fallbackDigest(version: string) {
  return `sha256:${createHash("sha256").update(`teatime-git:${version}`).digest("hex")}`;
}

async function loadCredential(): Promise<Credential | null> {
  try {
    const stored = JSON.parse(await readFile(CREDENTIAL_PATH, "utf8")) as Credential;
    if (typeof stored.id === "string" && typeof stored.credential === "string") return stored;
  } catch {
    return null;
  }
  return null;
}

async function saveCredential(value: Credential) {
  await mkdir("/var/lib/teatime", { recursive: true });
  await writeFile(CREDENTIAL_PATH, JSON.stringify(value, null, 2));
}

async function enroll(appVersion: string): Promise<Credential> {
  const response = await fetch(`${origin}/api/installations/enroll`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deploymentMode: "local", label }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Enroll failed: ${response.status}`);
  const body = (await response.json()) as { id?: unknown; credential?: unknown };
  if (typeof body.id !== "string" || typeof body.credential !== "string") throw new Error("Enroll returned no credential");
  const stored: Credential = { id: body.id, credential: body.credential, appVersion, lastSuccessfulUpdateAt: new Date().toISOString() };
  await saveCredential(stored);
  log(`Enrolled as ${stored.id}`);
  return stored;
}

async function ensureCredential(appVersion: string) {
  const existing = await loadCredential();
  if (existing) {
    if (existing.appVersion !== appVersion) {
      existing.appVersion = appVersion;
      existing.lastSuccessfulUpdateAt = new Date().toISOString();
      await saveCredential(existing);
    }
    return existing;
  }
  return enroll(appVersion);
}

async function probeHealth(): Promise<"healthy" | "unhealthy" | "unreachable"> {
  try {
    const response = await fetch("http://127.0.0.1:3000/api/health", { signal: AbortSignal.timeout(5000) });
    return response.ok ? "healthy" : "unhealthy";
  } catch {
    return "unreachable";
  }
}

async function latestSha(auth: Credential) {
  const response = await fetch(`${origin}/api/installations/channel`, {
    headers: {
      Authorization: `Bearer ${auth.credential}`,
      "X-Teatime-Installation": auth.id,
    },
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 404) return { gitSha: "", imageDigest: "" };
  if (!response.ok) throw new Error(`Channel failed: ${response.status}`);
  const body = (await response.json()) as { gitSha?: unknown; imageDigest?: unknown };
  return {
    gitSha: typeof body.gitSha === "string" ? body.gitSha : "",
    imageDigest: typeof body.imageDigest === "string" ? body.imageDigest : "",
  };
}

async function sendHeartbeat(auth: Credential, appVersion: string) {
  const appHealth = await probeHealth();
  const channel = await latestSha(auth).catch(() => ({ gitSha: "", imageDigest: "" }));
  const now = new Date().toISOString();
  const imageDigest =
    channel.gitSha && channel.gitSha === appVersion && channel.imageDigest.startsWith("sha256:")
      ? channel.imageDigest
      : fallbackDigest(appVersion);
  const response = await fetch(`${origin}/api/installations/heartbeat`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${auth.credential}`,
      "X-Teatime-Installation": auth.id,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      deploymentMode: "local",
      appVersion,
      imageDigest,
      appHealth,
      updaterHealth: "healthy",
      updateAvailable: Boolean(channel.gitSha && appVersion !== "unknown" && channel.gitSha !== appVersion),
      updateInProgress: false,
      lastSuccessfulUpdateAt: auth.lastSuccessfulUpdateAt ?? null,
      lastFailedUpdateAt: null,
      lastFailedUpdateError: null,
      lastSuccessfulHeartbeatAt: now,
      reportedAt: now,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Heartbeat failed: ${response.status}`);
  let publicName = "";
  try {
    const body = (await response.json()) as { publicName?: unknown };
    if (typeof body.publicName === "string") publicName = body.publicName.trim().toLowerCase();
  } catch {
    publicName = "";
  }
  await mkdir("/var/lib/teatime", { recursive: true });
  await writeFile(SHARE_PATH, JSON.stringify({ publicName }, null, 2));
  log(`Reported ${appHealth} ${appVersion}`);
}

async function tick() {
  const appVersion = await installedVersion();
  const auth = await ensureCredential(appVersion);
  await sendHeartbeat(auth, appVersion);
}

async function loop() {
  log(`Reporting to ${origin}`);
  for (;;) {
    try {
      await tick();
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      log(text.replace(/\s+/g, " ").trim().slice(0, 300));
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

async function main() {
  await new Promise((resolve) => setTimeout(resolve, 15000));
  await loop();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
