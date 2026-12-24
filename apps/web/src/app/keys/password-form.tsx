"use client";

import { useState } from "react";
import { deriveLoginVerifier, deriveVaultSecret, openApiKey, rememberVaultSecret, sealApiKey } from "@teatime/client-ai";
import type { StoredConnection } from "./key-manager";
import { publicPath } from "../../lib/public-path";

export function PasswordForm({
  userId,
  loginSalt,
  vaultSalt,
  connections,
}: {
  userId: string;
  loginSalt: string;
  vaultSalt: string;
  connections: StoredConnection[];
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (next.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (next !== again) {
      setError("Type the new password the same way twice.");
      return;
    }
    if (next === current) {
      setError("Choose a different password.");
      return;
    }
    setBusy(true);
    try {
      const currentSecret = await deriveVaultSecret(current, vaultSalt);
      const nextSecret = await deriveVaultSecret(next, vaultSalt);
      const keys = [];
      for (const connection of connections) {
        const raw = await openApiKey(connection, currentSecret);
        keys.push({ id: connection.id, ...(await sealApiKey(raw, nextSecret)) });
      }
      const response = await fetch(publicPath("/api/account/password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentVerifier: await deriveLoginVerifier(current, loginSalt),
          nextVerifier: await deriveLoginVerifier(next, loginSalt),
          keys,
        }),
      });
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(body?.error ?? "The password could not be changed.");
      await rememberVaultSecret(userId, nextSecret);
      setCurrent("");
      setNext("");
      setAgain("");
      setMessage("Password changed. Use it the next time you sign in.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The password could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)}>
      <p>This changes the password you use to sign in. Your saved keys stay on this account and are locked with the new password.</p>
      <label>
        Current password
        <input type="password" value={current} onChange={(event) => setCurrent(event.target.value)} autoComplete="current-password" required />
      </label>
      <label>
        New password
        <input type="password" value={next} onChange={(event) => setNext(event.target.value)} autoComplete="new-password" minLength={8} required />
      </label>
      <label>
        New password again
        <input type="password" value={again} onChange={(event) => setAgain(event.target.value)} autoComplete="new-password" minLength={8} required />
      </label>
      {error ? <p className="error">{error}</p> : null}
      {message ? <p className="notice">{message}</p> : null}
      <button type="submit" disabled={busy}>
        {busy ? "Changing password…" : "Change password"}
      </button>
    </form>
  );
}
