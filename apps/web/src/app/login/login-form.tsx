"use client";

import { useState } from "react";
import { deriveLoginVerifier, deriveVaultSecret, rememberVaultSecret } from "@teatime/client-ai";
import { PASSWORD_KEY_NOTICE } from "../../lib/key-copy";
import { publicPath } from "../../lib/public-path";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const saltResponse = await fetch(publicPath(`/api/auth/salt?email=${encodeURIComponent(email.trim().toLowerCase())}`));
      const salts = (await saltResponse.json()) as { loginSalt?: string; vaultSalt?: string; error?: string };
      if (!saltResponse.ok || !salts.loginSalt || !salts.vaultSalt) {
        throw new Error(salts.error ?? "That email and password did not match.");
      }
      const verifier = await deriveLoginVerifier(password, salts.loginSalt);
      const secret = await deriveVaultSecret(password, salts.vaultSalt);
      const response = await fetch(publicPath("/api/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), verifier }),
      });
      const body = (await response.json()) as { userId?: string; next?: string; error?: string };
      if (!response.ok || !body.userId) throw new Error(body.error ?? "That email and password did not match.");
      await rememberVaultSecret(body.userId, secret);
      window.location.assign(publicPath(body.next || "/dashboard"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That email and password did not match.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <p className="notice">{PASSWORD_KEY_NOTICE}</p>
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
          autoComplete="current-password"
          required
        />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <button type="submit" disabled={busy}>
        {busy ? "Checking password…" : "Sign in"}
      </button>
    </form>
  );
}
