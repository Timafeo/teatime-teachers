import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  getDb,
  localInstallationReports,
  localInstallations,
  publishedChannelVersions,
} from "@teatime/db";
import { and, desc, eq, ne } from "drizzle-orm";
import { isCentralDeployment } from "./deployment";

export const PUBLIC_NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
export const SHARE_ORIGIN = "https://school.teatimeteachers.com";

export const MISSED_REPORT_MS = 5 * 60 * 1000;
const DIGEST = /^sha256:[a-f0-9]{64}$/;
const SHA = /^[a-f0-9]{40}$/;
const FORBIDDEN = [
  "apiKey",
  "password",
  "vaultSecret",
  "schoolKey",
  "student",
  "teacher",
  "chat",
  "database",
  "records",
];

export function hashCredential(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function newCredential() {
  return randomBytes(32).toString("base64url");
}

export function credentialsMatch(plain: string, hash: string) {
  const left = Buffer.from(hashCredential(plain), "hex");
  const right = Buffer.from(hash, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export function rejectsInstallationSecrets(body: Record<string, unknown>) {
  return FORBIDDEN.some((key) => key in body);
}

export function validDigest(value: unknown): value is string {
  return typeof value === "string" && DIGEST.test(value);
}

export function validSha(value: unknown): value is string {
  return typeof value === "string" && SHA.test(value);
}

export function imageRefFor(digest: string) {
  return `ghcr.io/timafeo/teatime-teachers@${digest}`;
}

export async function requireCentral() {
  return isCentralDeployment();
}

export async function installationFromRequest(request: Request) {
  const id = request.headers.get("x-teatime-installation") ?? "";
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!id || !token) return null;
  const [row] = await getDb().select().from(localInstallations).where(eq(localInstallations.id, id)).limit(1);
  if (!row || row.revokedAt || !credentialsMatch(token, row.credentialHash)) return null;
  return row;
}

export async function currentChannel() {
  const [row] = await getDb()
    .select()
    .from(publishedChannelVersions)
    .where(eq(publishedChannelVersions.channel, "main"))
    .limit(1);
  return row ?? null;
}

export async function saveChannel(gitSha: string, imageDigest: string) {
  const imageRef = imageRefFor(imageDigest);
  await getDb()
    .insert(publishedChannelVersions)
    .values({ channel: "main", gitSha, imageDigest, imageRef, publishedAt: new Date() })
    .onConflictDoUpdate({
      target: publishedChannelVersions.channel,
      set: { gitSha, imageDigest, imageRef, publishedAt: new Date() },
    });
}

export async function createInstallation(label: string) {
  const credential = newCredential();
  const [row] = await getDb()
    .insert(localInstallations)
    .values({ label, credentialHash: hashCredential(credential) })
    .returning();
  return { installation: row, credential };
}

const ENROLL_KEYS = new Set(["label", "deploymentMode"]);

export function parsePublicName(value: unknown) {
  const name = String(value ?? "")
    .trim()
    .toLowerCase();
  if (!PUBLIC_NAME.test(name)) return null;
  return name;
}

export function shareAddress(name: string) {
  return `${SHARE_ORIGIN}/${name}`;
}

export function reportIsRecent(receivedAt: Date | null | undefined, now = Date.now()) {
  return Boolean(receivedAt && now - receivedAt.getTime() <= MISSED_REPORT_MS);
}

export async function installationByPublicName(name: string) {
  const [row] = await getDb().select().from(localInstallations).where(eq(localInstallations.publicName, name)).limit(1);
  return row ?? null;
}

export async function latestReport(installationId: string) {
  const [row] = await getDb()
    .select()
    .from(localInstallationReports)
    .where(eq(localInstallationReports.installationId, installationId))
    .limit(1);
  return row ?? null;
}

export async function assignPublicName(installationId: string, rawName: unknown) {
  const name = parsePublicName(rawName);
  if (!name) return { ok: false as const, error: "invalid" };
  const [installation] = await getDb().select().from(localInstallations).where(eq(localInstallations.id, installationId)).limit(1);
  if (!installation || installation.revokedAt) return { ok: false as const, error: "missing" };
  const report = await latestReport(installationId);
  const renaming = Boolean(installation.publicName);
  if (!renaming && (!report || !reportIsRecent(report.receivedAt) || report.appHealth !== "healthy")) {
    return { ok: false as const, error: "health" };
  }
  const [taken] = await getDb()
    .select({ id: localInstallations.id })
    .from(localInstallations)
    .where(and(eq(localInstallations.publicName, name), ne(localInstallations.id, installationId)))
    .limit(1);
  if (taken) return { ok: false as const, error: "taken" };
  await getDb().update(localInstallations).set({ publicName: name }).where(eq(localInstallations.id, installationId));
  return { ok: true as const, name };
}

export async function withdrawPublicName(installationId: string) {
  await getDb().update(localInstallations).set({ publicName: null }).where(eq(localInstallations.id, installationId));
}

export function parseEnroll(body: Record<string, unknown>) {
  if (Object.keys(body).some((key) => !ENROLL_KEYS.has(key))) return null;
  if (body.deploymentMode !== "local") return null;
  const label = String(body.label ?? "").replace(/\s+/g, " ").trim();
  if (label.length < 1 || label.length > 80) return null;
  return { label };
}

export async function listInstallationStatus() {
  const channel = await currentChannel();
  const installations = await getDb().select().from(localInstallations).orderBy(desc(localInstallations.createdAt));
  const reports = await getDb().select().from(localInstallationReports);
  const byId = new Map(reports.map((report) => [report.installationId, report]));
  const now = Date.now();
  return installations.map((installation) => {
    const report = byId.get(installation.id) ?? null;
    const recent = Boolean(report && now - report.receivedAt.getTime() <= MISSED_REPORT_MS);
    const current = Boolean(
      report &&
        channel &&
        (report.imageDigest === channel.imageDigest || (validSha(report.appVersion) && report.appVersion === channel.gitSha)),
    );
    const failedNewer = Boolean(
      report?.lastFailedUpdateAt &&
        (!report.lastSuccessfulUpdateAt || report.lastFailedUpdateAt > report.lastSuccessfulUpdateAt),
    );
    const named = Boolean(installation.publicName);
    const healthy = Boolean(recent && report?.appHealth === "healthy");
    return {
      installation,
      report,
      channel,
      recent,
      current,
      named,
      healthyForShare: healthy,
      shareAddress: installation.publicName ? shareAddress(installation.publicName) : null,
      upToDate: Boolean(recent && report?.appHealth === "healthy" && report.updaterHealth === "healthy" && current && !report.updateInProgress),
      behind: Boolean(recent && report && (!current || failedNewer)),
      failed: Boolean(recent && failedNewer),
      noRecentContact: !recent,
    };
  });
}

const HEARTBEAT_KEYS = new Set([
  "deploymentMode",
  "appVersion",
  "imageDigest",
  "appHealth",
  "updaterHealth",
  "updateAvailable",
  "updateInProgress",
  "lastSuccessfulUpdateAt",
  "lastFailedUpdateAt",
  "lastFailedUpdateError",
  "lastSuccessfulHeartbeatAt",
  "reportedAt",
]);

function optionalDate(value: unknown) {
  if (value == null) return null;
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function parseHeartbeat(body: Record<string, unknown>) {
  if (Object.keys(body).some((key) => !HEARTBEAT_KEYS.has(key))) return null;
  if (body.deploymentMode !== "local") return null;
  if (typeof body.appVersion !== "string" || body.appVersion.length < 1 || body.appVersion.length > 80) return null;
  if (!validDigest(body.imageDigest)) return null;
  if (body.appHealth !== "healthy" && body.appHealth !== "unhealthy" && body.appHealth !== "unreachable") return null;
  if (body.updaterHealth !== "healthy" && body.updaterHealth !== "unhealthy") return null;
  if (typeof body.updateAvailable !== "boolean" || typeof body.updateInProgress !== "boolean") return null;
  const lastSuccessfulUpdateAt = optionalDate(body.lastSuccessfulUpdateAt);
  const lastFailedUpdateAt = optionalDate(body.lastFailedUpdateAt);
  const lastSuccessfulHeartbeatAt = optionalDate(body.lastSuccessfulHeartbeatAt);
  const reportedAt = optionalDate(body.reportedAt);
  if (lastSuccessfulUpdateAt === undefined || lastFailedUpdateAt === undefined || lastSuccessfulHeartbeatAt === undefined || !reportedAt) {
    return null;
  }
  let lastFailedUpdateError: string | null = null;
  if (body.lastFailedUpdateError != null) {
    if (typeof body.lastFailedUpdateError !== "string" || body.lastFailedUpdateError.length > 300) return null;
    lastFailedUpdateError = body.lastFailedUpdateError;
  }
  return {
    deploymentMode: "local" as const,
    appVersion: body.appVersion,
    imageDigest: body.imageDigest as string,
    appHealth: body.appHealth,
    updaterHealth: body.updaterHealth,
    updateAvailable: body.updateAvailable,
    updateInProgress: body.updateInProgress,
    lastSuccessfulUpdateAt,
    lastFailedUpdateAt,
    lastFailedUpdateError,
    lastSuccessfulHeartbeatAt,
    reportedAt,
  };
}
