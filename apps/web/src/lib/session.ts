import { createHash, randomBytes } from "node:crypto";
import { identities, sessions, users, getDb } from "@teatime/db";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "teatime_session";
const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;

export type CurrentUser = {
  id: string;
  displayName: string | null;
  email: string;
};

export function newSessionToken() {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("base64url");
}

function sessionCookieSecure() {
  const origin = process.env.APP_ORIGIN ?? "";
  if (origin.startsWith("https:")) return true;
  if (origin.startsWith("http:")) return false;
  return process.env.NODE_ENV === "production";
}

function sessionCookiePath() {
  const prefix = process.env.TEATIME_PUBLIC_PREFIX ?? "";
  return prefix.startsWith("/") ? prefix : "/";
}

export async function setSessionCookie(token: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: sessionCookieSecure(),
    path: sessionCookiePath(),
    maxAge: THIRTY_DAYS_SECONDS,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: sessionCookieSecure(),
    path: sessionCookiePath(),
    maxAge: 0,
  });
}

export async function startSession(userId: string) {
  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
  await getDb().insert(sessions).values({
    userId,
    tokenHash: hashSessionToken(token),
    expiresAt,
  });
  await setSessionCookie(token);
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const rows = await getDb()
    .select({
      id: users.id,
      displayName: users.displayName,
      email: identities.providerAccountId,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(identities, and(eq(identities.userId, users.id), eq(identities.provider, "email")))
    .where(and(eq(sessions.tokenHash, hashSessionToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);

  return rows[0] ?? null;
}
