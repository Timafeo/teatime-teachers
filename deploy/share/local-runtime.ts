import { spawn, type ChildProcess } from "node:child_process";
import { readFile } from "node:fs/promises";
import { prepareShareCopy, shareServerDir } from "./rewrite-basepath.ts";
import { logShare } from "./protocol.ts";

const NAME_PATH = "/var/lib/teatime/public-share.json";
let child: ChildProcess | null = null;
let current = "";

async function readName() {
  try {
    const stored = JSON.parse(await readFile(NAME_PATH, "utf8")) as { publicName?: unknown };
    return typeof stored.publicName === "string" ? stored.publicName.trim().toLowerCase() : "";
  } catch {
    return "";
  }
}

function stopShare() {
  if (!child) return;
  child.kill("SIGTERM");
  child = null;
}

async function startShare(name: string) {
  stopShare();
  const root = await prepareShareCopy(name);
  const cwd = shareServerDir(root);
  child = spawn("node", ["server.js"], {
    cwd,
    env: {
      ...process.env,
      HOSTNAME: "127.0.0.1",
      PORT: process.env.SHARE_PORT || "3003",
      TEATIME_PUBLIC_PREFIX: `/${name}`,
    },
    stdio: "inherit",
  });
  child.on("exit", (code) => {
    logShare("share", `Share listener stopped: ${code ?? "null"}`);
    if (current === name) child = null;
  });
  logShare("share", `Serving /${name}`);
}

async function tick() {
  const name = await readName();
  if (name === current && (name === "" || child)) return;
  current = name;
  if (!name) {
    stopShare();
    logShare("share", "No public name");
    return;
  }
  await startShare(name);
}

async function loop() {
  for (;;) {
    try {
      await tick();
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      logShare("share", text.replace(/\s+/g, " ").trim().slice(0, 200));
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}

loop().catch((error) => {
  console.error(error);
  process.exit(1);
});
