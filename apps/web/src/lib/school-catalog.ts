import { capability, modelsWith } from "@teatime/client-ai";
import { connections, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { getAccountAccess } from "./account-access";
import { callEgress } from "./egress";
import { isServiceProvider } from "./providers";

const FRESH_MS = 3 * 24 * 60 * 60 * 1000;

export type SchoolServices = {
  writing: boolean;
  pictures: boolean;
  files: boolean;
  voice: boolean;
};

export type SchoolServiceRow = {
  provider: string;
  ids: string[];
  checkedAt: Date | null;
  unread: boolean;
  services: SchoolServices;
};

function asIds(value: unknown) {
  if (!Array.isArray(value)) return null;
  return value
    .filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 80)
    .slice(0, 2000);
}

export function servicesFromModels(ids: string[]): SchoolServices {
  return {
    writing: modelsWith(ids, [capability.textGeneration]).length > 0,
    pictures: modelsWith(ids, [capability.imageGeneration]).length > 0,
    files: modelsWith(ids, [capability.fileGeneration]).length > 0,
    voice: modelsWith(ids, [capability.liveVoice]).length > 0,
  };
}

function joinList(items: string[]) {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function describeSchoolServices(row: SchoolServiceRow) {
  if (row.unread) return "The model list has not been read yet.";
  if (row.ids.length === 0) return "The model list could not be read.";
  const enabled = [
    row.services.writing ? "writing" : "",
    row.services.pictures ? "pictures" : "",
    row.services.files ? "files" : "",
    row.services.voice ? "live voice" : "",
  ].filter(Boolean);
  const when = row.checkedAt
    ? ` Last checked ${row.checkedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}.`
    : "";
  if (enabled.length === 0) return `This key does not enable writing, pictures, files, or live voice.${when}`;
  return `This key enables ${joinList(enabled)}.${when}`;
}

async function schoolConnections(schoolId: string) {
  return getDb()
    .select({
      provider: connections.provider,
      ciphertext: connections.ciphertext,
      nonce: connections.nonce,
      modelIds: connections.modelIds,
      modelsCheckedAt: connections.modelsCheckedAt,
    })
    .from(connections)
    .where(
      and(eq(connections.ownerType, "organization"), eq(connections.ownerId, schoolId), eq(connections.custody, "school")),
    );
}

async function storeModels(schoolId: string, provider: string, ids: string[] | null) {
  await getDb()
    .update(connections)
    .set({ modelIds: ids, modelsCheckedAt: new Date() })
    .where(
      and(
        eq(connections.ownerType, "organization"),
        eq(connections.ownerId, schoolId),
        eq(connections.custody, "school"),
        eq(connections.provider, provider),
      ),
    );
}

export async function rememberSchoolModels(schoolId: string, provider: string, ids: string[]) {
  const clean = asIds(ids);
  if (!clean?.length) return;
  await storeModels(schoolId, provider, clean);
}

/** Ask the provider which models this school key can use, and keep that list. */
export async function refreshSchoolModels(schoolId: string, provider: string) {
  const [row] = (await schoolConnections(schoolId)).filter((item) => item.provider === provider);
  if (!row) return null;
  const listed = await callEgress("/models", {
    ciphertext: row.ciphertext,
    nonce: row.nonce,
    provider,
  }).catch(() => null);
  const ids = asIds(listed?.ids);
  if (!ids) {
    await storeModels(schoolId, provider, row.modelIds ?? null);
    return null;
  }
  await storeModels(schoolId, provider, ids);
  return ids;
}

function toRow(
  provider: string,
  ids: string[] | null,
  checkedAt: Date | null,
): SchoolServiceRow {
  const unread = ids === null && checkedAt === null;
  const known = ids ?? [];
  return {
    provider,
    ids: known,
    checkedAt,
    unread,
    services: servicesFromModels(known),
  };
}

export async function readSchoolServices(schoolId: string, force = false) {
  const rows = await schoolConnections(schoolId);
  const listed: SchoolServiceRow[] = [];
  for (const row of rows) {
    if (!isServiceProvider(row.provider)) continue;
    const checkedAt = row.modelsCheckedAt;
    const stale = !checkedAt || Date.now() - checkedAt.getTime() > FRESH_MS;
    if (force || stale) {
      const refreshed = await refreshSchoolModels(schoolId, row.provider);
      listed.push(toRow(row.provider, refreshed ?? asIds(row.modelIds), new Date()));
      continue;
    }
    listed.push(toRow(row.provider, asIds(row.modelIds), checkedAt));
  }
  return listed;
}

export async function schoolServiceListsForUser(userId: string) {
  const access = await getAccountAccess(userId);
  if (!access?.schoolId) return [];
  return readSchoolServices(access.schoolId);
}
