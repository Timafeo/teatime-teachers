"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { parseToolProposal } from "@teatime/client-ai";
import { asksForMedia, requestToolDesign, type DesignTurn } from "../app/tools/mine/designer";
import { PersonalKeysNotice, useLiveKey } from "./key-dock";
import type { StoredConnection } from "../app/keys/key-manager";
import type { KeyOption } from "../lib/providers";
import { providerLabel } from "../lib/providers";
import { publicPath } from "../lib/public-path";
import { usePersonalModels } from "../lib/use-personal-models";
import { ToolBuilderLoader } from "./tool-builder-loader";
import "./tool-builder.css";

export function CreateToolModal({
  userId,
  loginSalt,
  vaultSalt,
  connections,
  keyOptions,
  selectedKey,
  personalOnly,
  onClose,
}: {
  userId: string;
  loginSalt: string;
  vaultSalt: string;
  connections: StoredConnection[];
  keyOptions: KeyOption[];
  selectedKey: string;
  personalOnly: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const keyId = useLiveKey(selectedKey, keyOptions);
  const [connectionId, setConnectionId] = useState("");
  const [description, setDescription] = useState("");
  const [examples, setExamples] = useState<string[]>([]);
  const [turns, setTurns] = useState<DesignTurn[]>([]);
  const [notice, setNotice] = useState("");
  const [phase, setPhase] = useState<"prompt" | "loading" | "ready">("prompt");
  const [shownPrompt, setShownPrompt] = useState("");
  const [toolId, setToolId] = useState("");
  const selected = keyOptions.find((option) => option.id === keyId) ?? keyOptions[0];
  const providerConnections = connections.filter((item) => item.provider === selected?.provider);
  const connection = providerConnections.find((item) => item.id === connectionId) ?? providerConnections[0];
  const schoolRun = selected?.source === "school";
  const personal = usePersonalModels({ userId, loginSalt, vaultSalt, connection: schoolRun ? undefined : connection });

  useEffect(() => {
    document.body.classList.add("loader-scroll-lock");
    return () => document.body.classList.remove("loader-scroll-lock");
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && phase === "prompt") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, phase]);

  async function onDescribe(event: React.FormEvent) {
    event.preventDefault();
    const typed = description.trim();
    if (!typed) {
      personal.setError("Say what you usually ask an assistant to do.");
      return;
    }
    const text = withExamples(typed, examples);
    if (asksForMedia(text) || turns.some((turn) => turn.role === "user" && asksForMedia(turn.content))) {
      setNotice("These tools return a written result. Describe the writing you want instead.");
      return;
    }
    setNotice("");
    personal.setError("");
    setShownPrompt(text);
    setPhase("loading");
    try {
      const designed = await requestToolDesign({
        text,
        turns,
        schoolRun,
        provider: selected?.provider ?? "openai",
        openKey: () => personal.openKey(),
        models: personal.models,
      });
      if (!designed.ok) {
        personal.setError(designed.error);
        setPhase("prompt");
        return;
      }
      const parsed = parseToolProposal(designed.raw);
      if (!parsed) {
        personal.setError("That description could not be turned into a tool. Say what you usually type, and what you want back.");
        setPhase("prompt");
        return;
      }
      if (parsed.kind === "written-only") {
        setNotice("These tools return a written result. Describe the writing you want instead.");
        setPhase("prompt");
        return;
      }
      if (parsed.kind === "rejected") {
        personal.setError("That tool was not saved. A question name came back with stray formatting. Describe it once more.");
        setPhase("prompt");
        return;
      }
      if (parsed.kind === "ask") {
        setTurns([...designed.nextTurns, { role: "assistant", content: parsed.question }]);
        setNotice(parsed.question);
        setDescription("");
        setPhase("prompt");
        return;
      }
      const saved = await fetch(publicPath("/api/tools/mine"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const kept = (await saved.json().catch(() => null)) as { id?: string; error?: string } | null;
      if (!saved.ok || !kept?.id) {
        personal.setError(kept?.error ?? "That tool could not be kept.");
        setPhase("prompt");
        return;
      }
      setToolId(kept.id);
      setPhase("ready");
      router.refresh();
    } catch {
      personal.setError("That description could not be turned into a tool.");
      setPhase("prompt");
    }
  }

  function buildAnother() {
    setPhase("prompt");
    setDescription("");
    setExamples([]);
    setTurns([]);
    setNotice("");
    setToolId("");
    personal.setError("");
  }

  return (
    <>
      {phase === "prompt" ? (
        <div className="create-tool-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
          <div className="create-tool-card" role="dialog" aria-modal="true" aria-labelledby="create-tool-title">
            <div className="create-tool-head">
              <h2 id="create-tool-title">Create New Tool</h2>
              <button className="create-tool-x" type="button" aria-label="Close" onClick={onClose}>×</button>
            </div>
            {keyOptions.length === 0 ? (
              <p className="notice">Add a key before you can describe a tool.</p>
            ) : !schoolRun && !personal.unlocked ? (
              <form onSubmit={personal.unlock}>
                <p>Enter the password you use to sign in. This browser uses it to open your keys and does not send it to Teatime.</p>
                <label>
                  Password
                  <input type="password" value={personal.password} onChange={(event) => personal.setPassword(event.target.value)} required />
                </label>
                {personal.error ? <p className="error">{personal.error}</p> : null}
                <button type="submit" disabled={personal.busy}>{personal.busy ? "Unlocking…" : "Unlock"}</button>
              </form>
            ) : (
              <form onSubmit={(event) => void onDescribe(event)}>
                {personalOnly ? <PersonalKeysNotice /> : null}
                {!schoolRun && providerConnections.length > 1 ? (
                  <label>
                    Key
                    <select value={connection?.id ?? ""} onChange={(event) => setConnectionId(event.target.value)}>
                      {providerConnections.map((item) => (
                        <option key={item.id} value={item.id}>{providerLabel(item.provider)}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {notice ? <p className="notice">{notice}</p> : null}
                <label>
                  What do you use an assistant for?
                  <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={4} required placeholder="Say what you usually ask for, and what you want back." />
                </label>
                {examples.map((example, index) => (
                  <label key={index}>
                    Example {index + 1}
                    <textarea value={example} rows={2} onChange={(event) => setExamples((current) => current.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)))} />
                  </label>
                ))}
                {personal.error ? <p className="error">{personal.error}</p> : null}
                <div className="create-tool-actions">
                  <button className="quiet" type="button" onClick={() => setExamples((current) => [...current, ""])}>Add example</button>
                  <button type="submit" disabled={!schoolRun && personal.models.length === 0}>Create Tool</button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
      <ToolBuilderLoader
        open={phase !== "prompt"}
        done={phase === "ready"}
        prompt={shownPrompt}
        onOpenTool={() => router.push(`/tools/mine/${toolId}`)}
        onBuildAnother={buildAnother}
      />
    </>
  );
}

function withExamples(text: string, examples: string[]) {
  const filled = examples.map((example) => example.trim()).filter(Boolean);
  return filled.reduce((line, example, index) => `${line}. Here is ${index === 0 ? "an" : "another"} example: "${example}"`, text);
}
