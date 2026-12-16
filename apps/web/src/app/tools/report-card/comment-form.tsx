"use client";

import { useEffect, useState } from "react";
import {
  forgetVaultSecret,
  openApiKey,
  readRememberedVaultSecret,
  VaultPasswordError,
  type PowerLevel,
} from "@teatime/client-ai";
import { useLiveKey } from "../../../components/key-dock";
import { Markdown } from "../../../components/markdown";
import { ModelInfo } from "../../../components/model-info";
import { PowerIncreaseDialog, type IncreaseChoice } from "../../../components/power-increase-dialog";
import { PowerLevelPicker } from "../../../components/power-level";
import { mergeTrail, ToolWorkModal, workPhrase, type TrailItem } from "../../../components/tool-trail";
import { ToolWizard } from "../../../components/tool-wizard";
import { rememberAccountPassword } from "../../../lib/browser-unlock";
import { executeWorkflow } from "../../../lib/execute-workflow";
import { OLD_KEY_MESSAGE } from "../../../lib/key-copy";
import { callTarget, providerLabel, type KeyOption } from "../../../lib/providers";
import { personalModelIds } from "../../../lib/prove-key";
import { reportCardWorkflow } from "../../../lib/tool-steps";
import { reportCardToolId, usePowerLevel } from "../../../lib/use-power-level";
import type { StoredConnection } from "../../keys/key-manager";

const lengths = [
  { id: "brief", label: "A few sentences" },
  { id: "paragraph", label: "One paragraph" },
  { id: "detailed", label: "Two paragraphs" },
  { id: "custom", label: "Custom" },
];

export function CommentForm({
  userId,
  loginSalt,
  vaultSalt,
  connections,
  keyOptions,
  selectedKey,
}: {
  userId: string;
  loginSalt: string;
  vaultSalt: string;
  connections: StoredConnection[];
  keyOptions: KeyOption[];
  selectedKey: string;
}) {
  const [connectionId, setConnectionId] = useState(connections[0]?.id ?? "");
  const [password, setPassword] = useState("");
  const [unlocked, setUnlocked] = useState(true);
  const power = usePowerLevel(userId, reportCardToolId);
  const keyId = useLiveKey(selectedKey, keyOptions);
  const selected = keyOptions.find((option) => option.id === keyId) ?? keyOptions[0];
  const schoolRun = selected?.source === "school";
  const [models, setModels] = useState<string[]>([]);
  const [outputModel, setOutputModel] = useState<string | null>(null);
  const [studentName, setStudentName] = useState("");
  const [positives, setPositives] = useState("");
  const [improvements, setImprovements] = useState("");
  const [subject, setSubject] = useState("");
  const [curriculum, setCurriculum] = useState("");
  const [length, setLength] = useState("paragraph");
  const [customLength, setCustomLength] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [trail, setTrail] = useState<TrailItem[]>([]);
  const [pending, setPending] = useState<{ resolve: (choice: IncreaseChoice) => void; question?: string } | null>(null);

  const providerConnections = connections.filter((item) => item.provider === selected?.provider);
  const connection = providerConnections.find((item) => item.id === connectionId) ?? providerConnections[0];

  async function loadModels(secret: string, selected = connection) {
    if (!selected) return;
    const apiKey = await openApiKey(selected, secret);
    const result = await personalModelIds(selected.provider, apiKey);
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
    // The connection list is fixed for this page load. Model reload on key change is handled below.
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

  async function onConnectionChange(nextId: string) {
    setConnectionId(nextId);
    const secret = await readRememberedVaultSecret(userId);
    const next = connections.find((item) => item.id === nextId);
    if (!secret || !next) return;
    setError("");
    try {
      await loadModels(secret, next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load models.");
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
        const target = callTarget(connection.provider, opened);
        personal = {
          apiKey: target.apiKey,
          baseUrl: target.baseUrl,
          models,
          connectionId: connection.id,
          usagePath: "/api/org/tools/usage",
        };
      }
      const outcome = await executeWorkflow({
        workflow: reportCardWorkflow,
        toolId: "report-card",
        answers: { subject, studentName, positives, improvements, curriculum, length, customLength },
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
      setError(caught instanceof VaultPasswordError ? OLD_KEY_MESSAGE : caught instanceof Error ? caught.message : "The comment could not be written.");
    } finally {
      setBusy(false);
      setWriting(false);
    }
  }

  async function onCopy() {
    await navigator.clipboard.writeText(output);
    setCopied(true);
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

  return (
    <>
    {pending ? (
      <PowerIncreaseDialog
        kinds={["reply"]}
        offerContinue={false}
        offerIncrease
        question={pending.question}
        onChoose={(choice) => pending.resolve(choice)}
      />
    ) : null}
    <ToolWorkModal open={writing} task={workPhrase(trail)} />
    <ToolWizard
      storageKey={`report-card:${userId}`}
      generating={writing}
      onSubmit={onSubmit}
      pages={[
        {
          id: "class",
          label: "Class",
          content: (
            <>
              <label className="tool-field">
                <span className="tool-caption">
                  Subject <span className="tool-optional">optional</span>
                </span>
                <input name="subject" value={subject} onChange={(event) => setSubject(event.target.value)} />
              </label>
              <label className="tool-field">
                <span className="tool-caption">
                  Curriculum or class context <span className="tool-optional">optional</span>
                </span>
                <textarea name="curriculum" value={curriculum} onChange={(event) => setCurriculum(event.target.value)} rows={4} />
              </label>
              <label className="tool-field">
                <span className="tool-caption">Length</span>
                <select name="length" value={length} onChange={(event) => setLength(event.target.value)}>
                  {lengths.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              {length === "custom" ? (
                <label className="tool-field">
                  <span className="tool-caption">
                    Custom length <span className="tool-required">required</span>
                  </span>
                  <input
                    name="customLength"
                    value={customLength}
                    onChange={(event) => setCustomLength(event.target.value)}
                    placeholder="How long should it be? For example, three sentences or about 50 words."
                    data-needed=""
                  />
                </label>
              ) : null}
            </>
          ),
        },
        {
          id: "student",
          label: "Student",
          content: (
            <>
              <label className="tool-field">
                <span className="tool-caption">
                  Student name <span className="tool-required">required</span>
                </span>
                <input name="studentName" value={studentName} onChange={(event) => setStudentName(event.target.value)} data-needed="" />
              </label>
              <label className="tool-field">
                <span className="tool-caption">
                  What is going well <span className="tool-optional">optional</span>
                </span>
                <textarea name="positives" value={positives} onChange={(event) => setPositives(event.target.value)} rows={4} />
              </label>
              <label className="tool-field">
                <span className="tool-caption">
                  What can improve <span className="tool-optional">optional</span>
                </span>
                <textarea name="improvements" value={improvements} onChange={(event) => setImprovements(event.target.value)} rows={4} />
              </label>
              {providerConnections.length > 1 ? (
                <label className="tool-field">
                  <span className="tool-caption">Key</span>
                  <select name="connection" value={connectionId} onChange={(event) => void onConnectionChange(event.target.value)}>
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
          ),
        },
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
                  <button className="quiet" type="button" onClick={() => void onCopy()}>
                    {copied ? "Copied" : "Copy comment"}
                  </button>
                </div>
              ) : null}
            </>
          ),
        },
      ]}
    />
    </>
  );
}
