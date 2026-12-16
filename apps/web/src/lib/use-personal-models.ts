"use client";

import { useEffect, useState } from "react";
import { forgetVaultSecret, openApiKey, readRememberedVaultSecret, VaultPasswordError } from "@teatime/client-ai";
import type { StoredConnection } from "../app/keys/key-manager";
import { rememberAccountPassword } from "./browser-unlock";
import { OLD_KEY_MESSAGE } from "./key-copy";
import { personalModelIds } from "./prove-key";

export function usePersonalModels(input: {
  userId: string;
  loginSalt: string;
  vaultSalt: string;
  connection: StoredConnection | undefined;
}) {
  const [unlocked, setUnlocked] = useState(true);
  const [models, setModels] = useState<string[]>([]);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadModels(secret: string, selected = input.connection) {
    if (!selected) return;
    const apiKey = await openApiKey(selected, secret);
    const result = await personalModelIds(selected.provider, apiKey);
    if (!result.ok) throw new Error(result.message);
    setModels(result.ids);
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const secret = await readRememberedVaultSecret(input.userId);
      if (cancelled) return;
      if (!secret || !input.connection) {
        setUnlocked(false);
        return;
      }
      setUnlocked(true);
      try {
        await loadModels(secret);
      } catch (caught) {
        if (cancelled) return;
        if (caught instanceof VaultPasswordError) {
          await forgetVaultSecret(input.userId);
          setUnlocked(false);
          setError("Enter your account password to open your keys on this browser.");
        } else {
          setUnlocked(true);
          setError(caught instanceof Error ? caught.message : "Could not load models.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // Reload when the chosen key changes. The password form covers the first unlock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input.userId, input.connection?.id]);

  async function unlock(event: React.FormEvent) {
    event.preventDefault();
    if (!input.connection) return;
    setBusy(true);
    setError("");
    try {
      const secret = await rememberAccountPassword(input.userId, password, input.loginSalt, input.vaultSalt);
      setUnlocked(true);
      await loadModels(secret);
    } catch (caught) {
      setError(caught instanceof VaultPasswordError ? OLD_KEY_MESSAGE : caught instanceof Error ? caught.message : "Could not unlock.");
    } finally {
      setBusy(false);
    }
  }

  async function openKey() {
    if (!input.connection) throw new Error("Add your own key before this can run.");
    const secret = await readRememberedVaultSecret(input.userId);
    if (!secret) throw new Error("Enter your account password to open your keys on this browser.");
    return openApiKey(input.connection, secret);
  }

  return { unlocked, models, password, setPassword, error, setError, busy, setBusy, unlock, openKey };
}
