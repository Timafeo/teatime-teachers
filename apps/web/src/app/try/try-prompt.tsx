"use client";

import { useState } from "react";
import { openApiKey, readRememberedVaultSecret, streamOpenAiChat, VaultPasswordError } from "@teatime/client-ai";
import type { StoredConnection } from "../keys/key-manager";

export function TryPrompt({ userId, connections }: { userId: string; connections: StoredConnection[] }) {
  const [connectionId, setConnectionId] = useState(connections[0]?.id ?? "");
  const [model, setModel] = useState("gpt-4o-mini");
  const [prompt, setPrompt] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const connection = connections.find((item) => item.id === connectionId);
    if (!connection) return;
    setBusy(true);
    setError("");
    setOutput("");
    try {
      const secret = await readRememberedVaultSecret(userId);
      if (!secret) throw new Error("Sign in again on this browser, then open Personal API keys.");
      const apiKey = await openApiKey(connection, secret);
      await streamOpenAiChat({
        apiKey,
        model: model.trim(),
        prompt,
        onDelta: (text) => setOutput((current) => current + text),
      });
    } catch (caught) {
      setError(
        caught instanceof VaultPasswordError
          ? "This key was protected by an older password, so it can no longer be opened. Remove it on the Keys page, then add it again from your provider."
          : caught instanceof Error
            ? caught.message
            : "The call failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <label>
        Key
        <select value={connectionId} onChange={(event) => setConnectionId(event.target.value)}>
          {connections.map((connection) => (
            <option key={connection.id} value={connection.id}>
              {connection.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Model
        <input value={model} onChange={(event) => setModel(event.target.value)} required />
      </label>
      <label>
        Prompt
        <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={5} required />
      </label>
      <button type="submit" disabled={busy}>
        {busy ? "Streaming…" : "Send from this browser"}
      </button>
      {error ? <p className="error">{error}</p> : null}
      {output ? <pre>{output}</pre> : null}
    </form>
  );
}
