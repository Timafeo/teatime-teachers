"use client";

import { useState } from "react";
import { deriveLoginVerifier, deriveVaultSecret, randomSalt, rememberVaultSecret } from "@teatime/client-ai";
import { PASSWORD_KEY_NOTICE, SCHOOL_ACCOUNT_NOTICE } from "../../lib/key-copy";

export function SignUpForm({ kind = "teacher" }: { kind?: "teacher" | "school" }) {
  const [schoolName, setSchoolName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      setError("Use a password of at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Those passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const loginSalt = randomSalt();
      const vaultSalt = randomSalt();
      const verifier = await deriveLoginVerifier(password, loginSalt);
      const secret = await deriveVaultSecret(password, vaultSalt);
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          email: email.trim().toLowerCase(),
          loginSalt,
          vaultSalt,
          verifier,
          kind,
          schoolName: schoolName.trim(),
        }),
      });
      const body = (await response.json()) as { userId?: string; next?: string; error?: string };
      if (!response.ok || !body.userId) throw new Error(body.error ?? "The account could not be saved. Try again.");
      await rememberVaultSecret(body.userId, secret);
      window.location.assign(body.next || "/dashboard");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The account could not be saved. Try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <p className="notice">{kind === "school" ? SCHOOL_ACCOUNT_NOTICE : PASSWORD_KEY_NOTICE}</p>
      {kind === "school" ? (
        <label>
          School name
          <input value={schoolName} onChange={(event) => setSchoolName(event.target.value)} autoComplete="organization" required />
        </label>
      ) : null}
      <label>
        Name
        <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" required />
      </label>
      <label>
        Email
        <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </label>
      <label>
        Confirm password
        <input
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <button type="submit" disabled={busy}>
        {busy ? "Creating account…" : kind === "school" ? "Create school account" : "Create account"}
      </button>
    </form>
  );
}
