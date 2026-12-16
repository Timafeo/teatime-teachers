import { createHash } from "node:crypto";
import { identities, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";

export function cleanEmail(value: unknown) {
  return String(value ?? "").trim().toLowerCase();
}

export function validEmail(email: string) {
  return email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isUniqueViolation(error: unknown) {
  const candidate = error as { code?: string; cause?: { code?: string } };
  return candidate.code === "23505" || candidate.cause?.code === "23505";
}

function decoySalt(email: string, label: string) {
  return createHash("sha256").update(`teatime-decoy-v1:${label}:${email}`).digest().subarray(0, 16).toString("base64url");
}

export function decoySalts(email: string) {
  return {
    loginSalt: decoySalt(email, "login"),
    vaultSalt: decoySalt(email, "vault"),
  };
}

export async function readJsonObject(request: Request) {
  const body = (await request.json()) as unknown;
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  return body as Record<string, unknown>;
}

export function rejectsRawSecret(body: Record<string, unknown>) {
  return "password" in body || "apiKey" in body || "vaultSecret" in body;
}

function decodedLength(value: unknown) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) return 0;
  return Buffer.from(value, "base64url").length;
}

export function validSalt(value: unknown) {
  return decodedLength(value) === 16;
}

export function validVerifier(value: unknown) {
  return decodedLength(value) === 32;
}

export async function saltsForUser(userId: string) {
  const [identity] = await getDb()
    .select({
      loginSalt: identities.loginSalt,
      vaultSalt: identities.vaultSalt,
    })
    .from(identities)
    .where(and(eq(identities.userId, userId), eq(identities.provider, "email")))
    .limit(1);
  if (!identity?.loginSalt || !identity.vaultSalt) return null;
  return { loginSalt: identity.loginSalt, vaultSalt: identity.vaultSalt };
}

export async function emailIdentity(email: string) {
  const [identity] = await getDb()
    .select({
      userId: identities.userId,
      passwordHash: identities.passwordHash,
      loginSalt: identities.loginSalt,
      vaultSalt: identities.vaultSalt,
    })
    .from(identities)
    .where(and(eq(identities.provider, "email"), eq(identities.providerAccountId, email)))
    .limit(1);
  return identity ?? null;
}
