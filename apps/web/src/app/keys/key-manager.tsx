"use client";

import { useEffect, useState } from "react";
import type { SealedKey } from "@teatime/client-ai";
import {
  openApiKey,
  readRememberedVaultSecret,
  sealApiKey,
  VaultPasswordError,
} from "@teatime/client-ai";
import { rememberAccountPassword } from "../../lib/browser-unlock";
import { OLD_KEY_MESSAGE, PASSWORD_KEY_NOTICE } from "../../lib/key-copy";
import { proveProviderKey } from "../../lib/prove-key";
import { keySections, ollamaEndpoint, ollamaLabel, providerLabel, type ServiceProvider } from "../../lib/providers";
import { publicPath } from "../../lib/public-path";

export type StoredConnection = SealedKey & {
  id: string;
  label: string;
  provider: string;
};

export function KeyManager({
  userId,
  loginSalt,
  vaultSalt,
  initialConnections,
  schoolName,
  coveredProviders,
}: {
  userId: string;
  loginSalt: string;
  vaultSalt: string;
  initialConnections: StoredConnection[];
  schoolName: string | null;
  coveredProviders: string[];
}) {
  const [connections, setConnections] = useState(initialConnections);
  const [provider, setProvider] = useState<ServiceProvider>("openai");
  const [apiKey, setApiKey] = useState("");
  const [ollamaHost, setOllamaHost] = useState("");
  const [ollamaPort, setOllamaPort] = useState("11434");
  const [password, setPassword] = useState("");
  const [needsPassword, setNeedsPassword] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void readRememberedVaultSecret(userId).then((value) => setNeedsPassword(!value));
  }, [userId]);

  async function vaultSecret() {
    const remembered = await readRememberedVaultSecret(userId);
    if (remembered) return remembered;
    setNeedsPassword(true);
    const secret = await rememberAccountPassword(userId, password, loginSalt, vaultSalt);
    setNeedsPassword(false);
    setPassword("");
    return secret;
  }

  function explain(caught: unknown) {
    if (caught instanceof VaultPasswordError) return OLD_KEY_MESSAGE;
    if (caught instanceof Error) return caught.message;
    return "Could not use that key.";
  }

  async function onSave(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const secret = await vaultSecret();
      const savingOllama = provider === "ollama";
      const endpoint = savingOllama ? ollamaEndpoint(ollamaHost, ollamaPort) : null;
      if (savingOllama && !endpoint) throw new Error("Enter the IP address and port of the computer running Ollama.");
      const rawKey = savingOllama ? endpoint! : apiKey.trim();
      await proveProviderKey(rawKey, provider);
      const sealed = await sealApiKey(rawKey, secret);
      const response = await fetch(publicPath("/api/connections"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: savingOllama ? ollamaLabel(ollamaHost, ollamaPort) : providerLabel(provider),
          provider,
          ...sealed,
        }),
      });
      const body = (await response.json()) as { error?: string; connection?: { id: string; label: string } };
      if (!response.ok || !body.connection) throw new Error(body.error ?? "The key could not be saved.");
      setConnections((current) => [
        { id: body.connection!.id, label: body.connection!.label, provider, ...sealed },
        ...current,
      ]);
      setApiKey("");
      setOllamaHost("");
      setMessage(savingOllama ? "Saved. Ollama answered a test message." : "Saved. A test message came back, so the key works.");
    } catch (caught) {
      setError(explain(caught));
    } finally {
      setBusy(false);
    }
  }

  async function onCheck(connection: StoredConnection) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const secret = await readRememberedVaultSecret(userId);
      if (!secret) {
        setNeedsPassword(true);
        throw new Error("Enter your password above before checking a key.");
      }
      const storedKey = await openApiKey(connection, secret);
      await proveProviderKey(storedKey, connection.provider);
      setMessage(connection.provider === "ollama" ? "Ollama answered a test message." : "A test message came back, so this key works.");
    } catch (caught) {
      setError(explain(caught));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(id: string) {
    setBusy(true);
    setError("");
    const response = await fetch(publicPath(`/api/connections/${id}`), { method: "DELETE" });
    if (response.ok) setConnections((current) => current.filter((connection) => connection.id !== id));
    else setError("Could not remove that key.");
    setBusy(false);
  }

  function coveredLabels(providers: readonly ServiceProvider[]) {
    if (!schoolName) return [];
    return providers.filter((item) => coveredProviders.includes(item)).map((item) => providerLabel(item));
  }

  return (
    <div>
      <p className="notice">{PASSWORD_KEY_NOTICE}</p>
      <div className="stack">
        {keySections.map((section) => {
          const covered = coveredLabels(section.providers);
          const saved = connections.filter(
            (connection) =>
              section.providers.includes(connection.provider as ServiceProvider) ||
              (section.id === "other" && !keySections.some((item) => item.providers.includes(connection.provider as ServiceProvider))),
          );
          const providers = section.providers;
          const chosen = providers.includes(provider) ? provider : providers[0];
          const ollama = chosen === "ollama";
          return (
            <section className="card" key={section.id}>
              <h2>{section.title}</h2>
              <p>{section.detail}</p>
              {covered.length > 0 ? (
                <p className="notice">
                  {schoolName} already provides {covered.join(" and ")}. You can add your own {covered.length === 1 ? "key" : "keys"} if
                  you want, or leave this section empty.
                </p>
              ) : null}
              {providers.length === 0 ? <p>Nothing to add in this section yet.</p> : null}
              {providers.length > 0 ? (
                <form onSubmit={onSave}>
                  <label>
                    Service
                    <select value={chosen} onChange={(event) => setProvider(event.target.value as ServiceProvider)}>
                      {providers.map((item) => (
                        <option key={item} value={item}>
                          {providerLabel(item)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {ollama ? (
                    <>
                      <label>
                        IP address
                        <input
                          value={ollamaHost}
                          onChange={(event) => setOllamaHost(event.target.value)}
                          placeholder="192.168.1.20"
                          autoComplete="off"
                          required
                        />
                      </label>
                      <label>
                        Port
                        <input value={ollamaPort} onChange={(event) => setOllamaPort(event.target.value)} inputMode="numeric" required />
                      </label>
                      <p>This browser calls that computer directly. Ollama must be running there, with gemma4:e4b installed, and it must accept requests from this browser. On a local school copy, save this from http://localhost:3000 . Chrome will not lock a key on the LAN HTTP address.</p>
                    </>
                  ) : (
                    <label>
                      API key
                      <input value={apiKey} onChange={(event) => setApiKey(event.target.value)} autoComplete="off" required />
                    </label>
                  )}
                  {needsPassword ? (
                    <label>
                      Password
                      <input
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        autoComplete="current-password"
                        minLength={8}
                        required
                      />
                    </label>
                  ) : null}
                  {needsPassword ? (
                    <p>Enter the password you use to sign in. This browser uses it to protect the key and does not send it to Teatime.</p>
                  ) : null}
                  <button type="submit" disabled={busy || needsPassword === null}>
                    {busy ? "Checking…" : "Check and save"}
                  </button>
                </form>
              ) : null}
              {saved.length === 0 ? null : (
                <ul>
                  {saved.map((connection) => (
                    <li key={connection.id}>
                      {connection.provider === "ollama" ? connection.label : `${providerLabel(connection.provider)} (personal)`}{" "}
                      <button type="button" onClick={() => onCheck(connection)} disabled={busy}>
                        {connection.provider === "ollama" ? "Check" : "Check key"}
                      </button>{" "}
                      <button type="button" onClick={() => onDelete(connection.id)} disabled={busy}>
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      {error ? <p className="error">{error}</p> : null}
      {message ? <p>{message}</p> : null}
    </div>
  );
}
