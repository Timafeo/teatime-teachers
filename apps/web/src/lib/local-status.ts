import { readFile } from "node:fs/promises";
import { getDb } from "@teatime/db";
import { sql } from "drizzle-orm";

export async function installedVersion() {
  const fromEnv = (process.env.TEATIME_GIT_SHA || "").trim();
  if (fromEnv) return fromEnv;
  try {
    const value = (await readFile("/opt/teatime/version", "utf8")).trim();
    return value || "unknown";
  } catch {
    return "unknown";
  }
}

export async function applicationReady() {
  try {
    await getDb().execute(sql`select 1`);
    return true;
  } catch {
    return false;
  }
}
