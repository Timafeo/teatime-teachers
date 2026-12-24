import { mkdir, readFile, writeFile } from "node:fs/promises";

type AppHealth = "healthy" | "unhealthy" | "unreachable";
type UpdaterHealth = "healthy" | "unhealthy";

type OpsState = {
  installedDigest: string;
  previousDigest: string;
  appVersion: string;
  updateInProgress: boolean;
  lastSuccessfulUpdateAt: string | null;
  lastFailedUpdateAt: string | null;
  lastFailedUpdateError: string | null;
  lastSuccessfulHeartbeatAt: string | null;
  configRevision: string;
};

type Channel = {
  gitSha: string;
  imageDigest: string;
  imageRef: string;
};

const STATE_PATH = "/var/lib/teatime-ops/state.json";
const IMAGE_NAME = "ghcr.io/timafeo/teatime-teachers";
const GIT_REMOTE = process.env.GIT_REMOTE ?? "https://github.com/Timafeo/teatime-teachers.git";
const dockerHost = process.env.DOCKER_HOST ?? "http://docker-proxy:2375";
const updateIntervalMs = Number(process.env.UPDATE_INTERVAL_SECONDS ?? "900") * 1000;
const heartbeatIntervalMs = Number(process.env.HEARTBEAT_INTERVAL_SECONDS ?? "60") * 1000;
const healthUrl = process.env.APP_HEALTH_URL ?? "http://teatime:3000/api/health";
const composeProject = process.env.COMPOSE_PROJECT ?? "teatime-local";

function log(message: string) {
  console.log(`${new Date().toISOString()} ${message}`);
}

function emptyState(): OpsState {
  return {
    installedDigest: "",
    previousDigest: "",
    appVersion: "",
    updateInProgress: false,
    lastSuccessfulUpdateAt: null,
    lastFailedUpdateAt: null,
    lastFailedUpdateError: null,
    lastSuccessfulHeartbeatAt: null,
    configRevision: "1",
  };
}

async function loadState(): Promise<OpsState> {
  try {
    return { ...emptyState(), ...(JSON.parse(await readFile(STATE_PATH, "utf8")) as OpsState) };
  } catch {
    return emptyState();
  }
}

async function saveState(state: OpsState) {
  await mkdir("/var/lib/teatime-ops", { recursive: true });
  await writeFile(STATE_PATH, JSON.stringify(state, null, 2));
}

function clipError(error: unknown) {
  const text = error instanceof Error ? error.message : String(error);
  return text.replace(/\s+/g, " ").trim().slice(0, 300);
}

async function docker(path: string, init: RequestInit = {}) {
  return fetch(`${dockerHost}${path}`, init);
}

async function dockerOk(path: string, init: RequestInit = {}) {
  const response = await docker(path, init);
  if (!response.ok) {
    throw new Error(`Docker ${path} failed: ${response.status} ${await response.text()}`);
  }
  return response;
}

async function dockerJson<T>(path: string, init: RequestInit = {}) {
  const response = await dockerOk(path, init);
  if (response.status === 204) return null as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}

function registryAuth() {
  const token = process.env.GHCR_PULL_TOKEN ?? "";
  if (!token) return "";
  return Buffer.from(JSON.stringify({ username: "token", password: token, serveraddress: "ghcr.io" })).toString("base64");
}

function registryHeaders() {
  const headers: Record<string, string> = {};
  const auth = registryAuth();
  if (auth) headers["X-Registry-Auth"] = auth;
  return headers;
}

async function pullImage(imageRef: string) {
  const response = await docker(`/images/create?fromImage=${encodeURIComponent(imageRef)}`, {
    method: "POST",
    headers: registryHeaders(),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Image pull failed: ${response.status} ${body.slice(0, 200)}`);
  if (body.includes("errorDetail") || body.includes("\"error\"")) {
    throw new Error(`Image pull failed: ${body.slice(0, 200)}`);
  }
}

async function findAppContainer() {
  const filters = encodeURIComponent(
    JSON.stringify({
      label: [`com.docker.compose.project=${composeProject}`, "com.docker.compose.service=teatime"],
    }),
  );
  const rows = await dockerJson<Array<{ Id: string; State: string; Names: string[] }>>(`/containers/json?all=1&filters=${filters}`);
  return rows[0] ?? null;
}

async function inspectContainer(id: string) {
  return dockerJson<{
    Id: string;
    Name: string;
    Image: string;
    Config: Record<string, unknown>;
    HostConfig: Record<string, unknown>;
    NetworkSettings: { Networks: Record<string, { Aliases?: string[]; IPAMConfig?: unknown; DriverOpts?: unknown }> };
    State: { Running: boolean; Health?: { Status?: string } };
  }>(`/containers/${id}/json`);
}

async function probeHealth(): Promise<AppHealth> {
  const container = await findAppContainer();
  if (!container || container.State !== "running") return "unreachable";
  try {
    const response = await fetch(healthUrl, { signal: AbortSignal.timeout(5000) });
    return response.ok ? "healthy" : "unhealthy";
  } catch {
    return "unreachable";
  }
}

async function waitForHealthy(timeoutMs: number) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if ((await probeHealth()) === "healthy") return true;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  return false;
}

async function recreateApp(imageRef: string) {
  const current = await findAppContainer();
  if (!current) throw new Error("Application container was not found");
  const inspect = await inspectContainer(current.Id);
  const name = inspect.Name.replace(/^\//, "");
  await dockerOk(`/containers/${current.Id}/stop`, { method: "POST" });
  await dockerOk(`/containers/${current.Id}?force=1`, { method: "DELETE" });

  const networks = Object.entries(inspect.NetworkSettings.Networks ?? {});
  const created = await dockerJson<{ Id: string }>(`/containers/create?name=${encodeURIComponent(name)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...inspect.Config,
      Image: imageRef,
      HostConfig: inspect.HostConfig,
      NetworkingConfig: {
        EndpointsConfig: Object.fromEntries(
          networks.map(([network, endpoint]) => [
            network,
            {
              Aliases: endpoint.Aliases,
              IPAMConfig: endpoint.IPAMConfig,
              DriverOpts: endpoint.DriverOpts,
            },
          ]),
        ),
      },
    }),
  });
  await dockerOk(`/containers/${created.Id}/start`, { method: "POST" });
}

async function fetchChannel(): Promise<Channel | null> {
  const origin = process.env.CENTRAL_ORIGIN ?? "https://temp.teatimeteachers.com";
  const id = process.env.INSTALLATION_ID ?? "";
  const credential = process.env.INSTALLATION_CREDENTIAL ?? "";
  if (!id || !credential) return null;
  const response = await fetch(`${origin.replace(/\/$/, "")}/api/installations/channel`, {
    headers: {
      Authorization: `Bearer ${credential}`,
      "X-Teatime-Installation": id,
    },
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Channel request failed: ${response.status}`);
  return (await response.json()) as Channel;
}

async function fetchGithubMain(): Promise<Channel | null> {
  try {
    const response = await fetch(`${GIT_REMOTE}/info/refs?service=git-upload-pack`, {
      headers: { "User-Agent": "teatime-local-updater" },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
      log(`Public git version check failed: ${response.status}`);
      return null;
    }
    const text = await response.text();
    const gitSha = text.match(/([a-f0-9]{40}) refs\/heads\/main/)?.[1] ?? "";
    if (!/^[a-f0-9]{40}$/.test(gitSha)) {
      log("Public git main did not return a commit SHA");
      return null;
    }
    return {
      gitSha,
      imageDigest: "",
      imageRef: `${IMAGE_NAME}:${gitSha}`,
    };
  } catch (error) {
    log(`Public git version check failed: ${clipError(error)}`);
    return null;
  }
}

async function fetchPublished(): Promise<Channel | null> {
  const github = await fetchGithubMain();
  if (github) return github;
  try {
    const channel = await fetchChannel();
    if (channel) return channel;
  } catch (error) {
    log(`Channel request failed: ${clipError(error)}`);
  }
  return null;
}

async function currentDigest() {
  const container = await findAppContainer();
  if (!container) return "";
  const inspect = await inspectContainer(container.Id);
  const image = await dockerJson<{ RepoDigests?: string[]; Id: string }>(`/images/${inspect.Image}/json`);
  const digest = image.RepoDigests?.find((value) => value.includes("@sha256:"))?.split("@")[1] ?? "";
  return digest;
}

async function runUpdate(state: OpsState) {
  if (state.updateInProgress) return state;
  const channel = await fetchPublished();
  if (!channel) {
    log("No published digest is available yet");
    return state;
  }
  const running = (await currentDigest()) || state.installedDigest;
  if (!state.installedDigest && running) {
    state.installedDigest = running;
    await saveState(state);
  }
  if (channel.gitSha && channel.gitSha === state.appVersion) {
    log(`Already running ${channel.gitSha}`);
    return state;
  }

  log(`Updating from ${state.appVersion || running || "unknown"} to ${channel.gitSha}`);
  state.updateInProgress = true;
  await saveState(state);
  const previous = state.installedDigest || running;
  try {
    await pullImage(channel.imageRef);
    await recreateApp(channel.imageRef);
    const healthy = await waitForHealthy(120000);
    if (!healthy) throw new Error("New version failed its health check");
    state.previousDigest = previous;
    state.installedDigest = (await currentDigest()) || channel.imageDigest;
    state.appVersion = channel.gitSha;
    state.lastSuccessfulUpdateAt = new Date().toISOString();
    state.lastFailedUpdateError = null;
    state.updateInProgress = false;
    await saveState(state);
    log(`Update succeeded: ${channel.imageDigest}`);
  } catch (error) {
    state.lastFailedUpdateAt = new Date().toISOString();
    state.lastFailedUpdateError = clipError(error);
    log(`Update failed: ${state.lastFailedUpdateError}`);
    try {
      const appHealth = await probeHealth();
      if (appHealth !== "healthy") {
        const current = await findAppContainer();
        if (current && current.State !== "running") {
          await dockerOk(`/containers/${current.Id}/start`, { method: "POST" });
        } else if (previous) {
          await pullImage(`${IMAGE_NAME}@${previous}`).catch(() => undefined);
          await recreateApp(`${IMAGE_NAME}@${previous}`);
        }
        await waitForHealthy(120000);
      }
    } catch (rollbackError) {
      state.lastFailedUpdateError = clipError(`${state.lastFailedUpdateError}; rollback failed: ${clipError(rollbackError)}`);
    }
    state.updateInProgress = false;
    await saveState(state);
  }
  return state;
}

async function sendHeartbeat(state: OpsState, updaterHealth: UpdaterHealth) {
  const origin = process.env.CENTRAL_ORIGIN ?? "https://temp.teatimeteachers.com";
  const id = process.env.INSTALLATION_ID ?? "";
  const credential = process.env.INSTALLATION_CREDENTIAL ?? "";
  if (!id || !credential) return state;
  const appHealth = await probeHealth();
  let latestSha = "";
  try {
    latestSha = (await fetchPublished())?.gitSha ?? "";
  } catch {
    latestSha = "";
  }
  const digest = state.installedDigest || (await currentDigest());
  if (!digest.startsWith("sha256:")) return state;
  const now = new Date().toISOString();
  const response = await fetch(`${origin.replace(/\/$/, "")}/api/installations/heartbeat`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${credential}`,
      "X-Teatime-Installation": id,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      deploymentMode: "local",
      appVersion: state.appVersion || "unknown",
      imageDigest: digest.startsWith("sha256:") ? digest : `sha256:${digest}`,
      appHealth,
      updaterHealth,
      updateAvailable: Boolean(latestSha && state.appVersion && latestSha !== state.appVersion),
      updateInProgress: state.updateInProgress,
      lastSuccessfulUpdateAt: state.lastSuccessfulUpdateAt,
      lastFailedUpdateAt: state.lastFailedUpdateAt,
      lastFailedUpdateError: state.lastFailedUpdateError,
      lastSuccessfulHeartbeatAt: state.lastSuccessfulHeartbeatAt,
      reportedAt: now,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (response.ok) {
    state.lastSuccessfulHeartbeatAt = now;
    await saveState(state);
  } else {
    log(`Heartbeat failed: ${response.status}`);
  }
  return state;
}

async function loop() {
  let state = await loadState();
  state.updateInProgress = false;
  await saveState(state);
  log("Updater started");

  const tickUpdate = async () => {
    try {
      state = await runUpdate(await loadState());
    } catch (error) {
      state = await loadState();
      state.lastFailedUpdateAt = new Date().toISOString();
      state.lastFailedUpdateError = clipError(error);
      state.updateInProgress = false;
      await saveState(state);
      log(`Update cycle failed: ${state.lastFailedUpdateError}`);
    }
  };

  const tickHeartbeat = async () => {
    try {
      state = await sendHeartbeat(await loadState(), "healthy");
    } catch {
      try {
        await sendHeartbeat(await loadState(), "unhealthy");
      } catch {
        // Keep serving locally even if the public site cannot be reached.
      }
    }
  };

  await tickHeartbeat();
  await tickUpdate();
  setInterval(() => void tickHeartbeat(), heartbeatIntervalMs);
  setInterval(() => void tickUpdate(), updateIntervalMs);
}

loop().catch((error) => {
  console.error(error);
  process.exit(1);
});
