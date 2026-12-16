"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  forgetVaultSecret,
  openApiKey,
  readRememberedVaultSecret,
  VaultPasswordError,
  type PowerLevel,
} from "@teatime/client-ai";
import type { StoredConnection } from "../app/keys/key-manager";
import { rememberAccountPassword } from "../lib/browser-unlock";
import { executeWorkflow } from "../lib/execute-workflow";
import { OLD_KEY_MESSAGE } from "../lib/key-copy";
import { callTarget, providerLabel, type KeyOption } from "../lib/providers";
import { personalModelIds } from "../lib/prove-key";
import { usePowerLevel } from "../lib/use-power-level";
import type { ToolWorkflow } from "../lib/tool-steps";
import { useLiveKey } from "./key-dock";
import { Markdown } from "./markdown";
import { ModelInfo } from "./model-info";
import { PowerIncreaseDialog, type IncreaseChoice } from "./power-increase-dialog";
import { PowerLevelPicker } from "./power-level";
import { mergeTrail, ToolWorkModal, workPhrase, type TrailItem } from "./tool-trail";
import { ToolWizard, type ToolStep } from "./tool-wizard";

export function ClassroomWriter({
  toolId,
  userId,
  loginSalt,
  vaultSalt,
  connections,
  keyOptions,
  selectedKey,
  steps,
  workflow,
  answers,
}: {
  toolId: string;
  userId: string;
  loginSalt: string;
  vaultSalt: string;
  connections: StoredConnection[];
  keyOptions: KeyOption[];
  selectedKey: string;
  steps: ToolStep[];
  workflow: ToolWorkflow;
  answers: Record<string, string>;
}) {
  const [connectionId, setConnectionId] = useState(connections[0]?.id ?? "");
  const [password, setPassword] = useState("");
  const [unlocked, setUnlocked] = useState(true);
  const power = usePowerLevel(userId, toolId);
  const keyId = useLiveKey(selectedKey, keyOptions);
  const selected = keyOptions.find((option) => option.id === keyId) ?? keyOptions[0];
  const schoolRun = selected?.source === "school";
  const [models, setModels] = useState<string[]>([]);
  const [outputModel, setOutputModel] = useState<string | null>(null);
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [trail, setTrail] = useState<TrailItem[]>([]);
  const [pending, setPending] = useState<{ resolve: (choice: IncreaseChoice) => void; question?: string } | null>(null);
  const providerConnections = connections.filter((item) => item.provider === selected?.provider);
  const connection = providerConnections.find((item) => item.id === connectionId) ?? providerConnections[0];

  async function loadModels(secret: string, next = connection) {
    if (!next) return;
    const apiKey = await openApiKey(next, secret);
    const result = await personalModelIds(next.provider, apiKey);
    if (!result.ok) throw new Error(result.message);
    setModels(result.ids);
  }

  useEffect(() => {
    if (schoolRun) {
      setModels([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const secret = await readRememberedVaultSecret(userId);
      if (cancelled) return;
      if (!secret) {
        setUnlocked(false);
        return;
      }
      setUnlocked(true);
      try {
        await loadModels(secret);
      } catch (caught) {
        if (cancelled) return;
        if (caught instanceof VaultPasswordError) {
          await forgetVaultSecret(userId);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, connection?.id, schoolRun, keyId]);

  async function onUnlock(event: React.FormEvent) {
    event.preventDefault();
    if (!connection) return;
    setBusy(true);
    setError("");
    try {
      const secret = await rememberAccountPassword(userId, password, loginSalt, vaultSalt);
      setUnlocked(true);
      await loadModels(secret, connection);
    } catch (caught) {
      setError(caught instanceof VaultPasswordError ? OLD_KEY_MESSAGE : caught instanceof Error ? caught.message : "Could not unlock.");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!schoolRun && !connection) return;
    setBusy(true);
    setError("");
    setOutput("");
    setOutputModel(null);
    setCopied(false);
    setTrail([]);
    try {
      let personal: { apiKey: string; baseUrl: string; models: string[]; connectionId: string | null; usagePath: string } | null = null;
      if (!schoolRun) {
        const secret = await readRememberedVaultSecret(userId);
        if (!secret || !connection) throw new Error("Enter your account password to open your keys on this browser.");
        const opened = await openApiKey(connection, secret);
        const target = callTarget(selected?.provider ?? "openai", opened);
        personal = {
          apiKey: target.apiKey,
          baseUrl: target.baseUrl,
          models,
          connectionId: connection.id,
          usagePath: "/api/org/tools/usage",
        };
      }
      const outcome = await executeWorkflow({
        workflow,
        toolId,
        answers,
        level: power.level,
        provider: selected?.provider ?? "openai",
        endpoint: "/api/org/tools/run",
        personal,
        onStart: () => setWriting(true),
        onProgress: (item) => setTrail((current) => mergeTrail(current, item)),
        onDelta: (text) => setOutput((current) => current + text),
        onModel: (value) => setOutputModel(value),
        onIncrease: async (level: PowerLevel) => {
          const choice = await new Promise<IncreaseChoice>((resolve) => setPending({ resolve }));
          setPending(null);
          if (choice !== "yes") return false;
          power.choose(level);
          return true;
        },
      });
      if (outcome === "declined") return;
    } catch (caught) {
      setError(caught instanceof VaultPasswordError ? OLD_KEY_MESSAGE : caught instanceof Error ? caught.message : "That could not be written.");
    } finally {
      setBusy(false);
      setWriting(false);
    }
  }

  if (!unlocked && !schoolRun) {
    return (
      <div className="tool-card">
        <form onSubmit={onUnlock}>
          <p>Enter the password you use to sign in. This browser uses it to open your keys and does not send it to Teatime.</p>
          <label className="tool-field">
            <span className="tool-caption">Password</span>
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          {error ? <p className="error">{error}</p> : null}
          <button className="tool-go" type="submit" disabled={busy}>
            Unlock
          </button>
        </form>
      </div>
    );
  }

  const levelPicker = (
    <>
      {!schoolRun && providerConnections.length > 1 ? (
        <label className="tool-field">
          <span className="tool-caption">Key</span>
          <select value={connection?.id ?? ""} onChange={(event) => setConnectionId(event.target.value)}>
            {providerConnections.map((item) => (
              <option key={item.id} value={item.id}>
                {providerLabel(item.provider)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <PowerLevelPicker value={power.level} onChange={power.choose} disabled={writing || Boolean(pending)} />
      {error && !writing ? <p className="error">{error}</p> : null}
    </>
  );
  const pages: ToolStep[] = [
    ...steps.map((step, index) => ({
      ...step,
      content: (
        <>
          {step.content}
          {index === steps.length - 1 ? levelPicker : null}
        </>
      ),
    })),
    {
      id: "result",
      label: "Result",
      content: (
        <>
          {error ? <p className="error">{error}</p> : null}
          {!writing && output ? (
            <div className="tool-result">
              <ModelInfo model={outputModel} />
              <Markdown>{output}</Markdown>
              <button type="button" className="quiet" onClick={() => void navigator.clipboard.writeText(output).then(() => setCopied(true))}>
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          ) : null}
        </>
      ),
    },
  ];

  return (
    <>
      {pending ? (
        <PowerIncreaseDialog kinds={["reply"]} offerContinue={false} offerIncrease question={pending.question} onChoose={(choice) => pending.resolve(choice)} />
      ) : null}
      <ToolWorkModal open={writing} task={workPhrase(trail)} />
      <ToolWizard storageKey={`${toolId}:${userId}`} pages={pages} generating={writing} onSubmit={onSubmit} />
    </>
  );
}

export function Field({
  caption,
  required,
  children,
}: {
  caption: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="tool-field">
      <span className="tool-caption">
        {caption} {required ? <span className="tool-required">required</span> : <span className="tool-optional">optional</span>}
      </span>
      {children}
    </label>
  );
}
