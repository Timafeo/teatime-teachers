"use client";

import { useEffect, useState } from "react";
import { readRememberedVaultSecret } from "@teatime/client-ai";
import { rememberAccountPassword } from "./browser-unlock";

export function useVault(userId: string, loginSalt: string, vaultSalt: string) {
  const [secret, setSecret] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void readRememberedVaultSecret(userId).then((value) => {
      if (cancelled) return;
      setSecret(value);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  async function unlock(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const next = await rememberAccountPassword(userId, password, loginSalt, vaultSalt);
      setSecret(next);
      setPassword("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That password did not open this browser.");
    } finally {
      setBusy(false);
    }
  }

  return { secret, ready, password, setPassword, error, setError, busy, unlock };
}
