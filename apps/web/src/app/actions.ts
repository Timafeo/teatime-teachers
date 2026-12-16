"use server";

import { sessions, getDb } from "@teatime/db";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { clearSessionCookie, hashSessionToken, SESSION_COOKIE } from "../lib/session";
import { cookies } from "next/headers";

export async function logOut() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await getDb().delete(sessions).where(eq(sessions.tokenHash, hashSessionToken(token)));
  }
  await clearSessionCookie();
  redirect("/");
}
