"use client";

import { useState } from "react";
import {
  capability,
  chooseModel,
  completeOpenAiStructured,
  parseToolProposal,
  toolDesignInstruction,
  toolProposalSchema,
  toolReplyFormat,
  type ToolProposal,
} from "@teatime/client-ai";
import { useLiveKey } from "../../../components/key-dock";
import { callTarget, providerLabel, type KeyOption } from "../../../lib/providers";
import { publicPath } from "../../../lib/public-path";
import { usePersonalModels } from "../../../lib/use-personal-models";
import type { StoredConnection } from "../../keys/key-manager";

type ReadyProposal = Extract<ToolProposal, { kind: "ready" }>;

export type DesignTurn = { role: "user" | "assistant"; content: string };

type KeptTool = {
  name: string;
  buttonLabel: string;
  explanation: string;
  instructions: string;
  fields: { label: string; required: boolean }[];
};

export function ToolDesigner({
  userId,
  loginSalt,
  vaultSalt,
  connections,
  keyOptions,
  selectedKey,
  toolId,
  current,
  readyModels = [],
}: {
  userId: string;
  loginSalt: string;
  vaultSalt: string;
  connections: StoredConnection[];
  keyOptions: KeyOption[];
  selectedKey: string;
  toolId?: string;
  current?: KeptTool;
  readyModels?: string[];
}) {
  const keyId = useLiveKey(selectedKey, keyOptions);
  const [connectionId, setConnectionId] = useState("");
  const [description, setDescription] = useState("");
  const [turns, setTurns] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [proposal, setProposal] = useState<ReadyProposal | null>(null);
  const [notice, setNotice] = useState("");
  const selected = keyOptions.find((option) => option.id === keyId) ?? keyOptions[0];
  const providerConnections = connections.filter((item) => item.provider === selected?.provider);
  const connection = providerConnections.find((item) => item.id === connectionId) ?? providerConnections[0];
  const schoolRun = selected?.source === "school";
  const personal = usePersonalModels({ userId, loginSalt, vaultSalt, connection: schoolRun ? undefined : connection });

  async function onDescribe(event: React.FormEvent) {
    event.preventDefault();
    const text = description.trim();
    if (!text) {
      personal.setError("Say what you usually ask an assistant to do.");
      return;
    }
    if (asksForMedia(text) || turns.some((turn) => turn.role === "user" && asksForMedia(turn.content))) {
      setNotice("These tools return a written result. Describe the writing you want instead.");
      return;
    }
    personal.setBusy(true);
    personal.setError("");
    setNotice("");
    setProposal(null);
    try {
      const designed = await requestToolDesign({
        text,
        turns,
        current,
        schoolRun,
        provider: selected?.provider ?? "openai",
        openKey: () => personal.openKey(),
        models: personal.models.length > 0 ? personal.models : readyModels,
      });
      if (!designed.ok) {
        personal.setError(designed.error);
        return;
      }
      const { raw, nextTurns } = designed;
      let parsed = parseToolProposal(raw);
      if (toolId && (parsed?.kind === "ask" || parsed?.kind === "rejected")) {
        const correction =
          parsed.kind === "rejected"
            ? "Nothing was saved. A question name included braces or commas from the data format. Return the revision again, and copy every question name that stays, exactly, as plain words."
            : "Apply that change now. Do not ask a question. Return the revised tool.";
        const retry = await requestToolDesign({
          text: correction,
          turns: [...nextTurns, { role: "assistant", content: parsed.kind === "ask" ? parsed.question : correction }],
          current,
          schoolRun,
          provider: selected?.provider ?? "openai",
          openKey: () => personal.openKey(),
          models: personal.models.length > 0 ? personal.models : readyModels,
        });
        if (retry.ok) {
          const again = parseToolProposal(retry.raw);
          if (again?.kind === "ready") parsed = again;
        }
      }
      if (parsed?.kind === "rejected") {
        personal.setError("That change was not saved. A question name came back with stray formatting, so the tool was left as it was.");
        return;
      }
      if (!parsed) {
        personal.setError("That description could not be turned into a tool. Say what you usually type, and what you want back.");
        return;
      }
      if (parsed.kind === "written-only") {
        setNotice("These tools return a written result. Describe the writing you want instead.");
        return;
      }
      if (parsed.kind === "ask") {
        setTurns([...nextTurns, { role: "assistant", content: parsed.question }]);
        setNotice(parsed.question);
        return;
      }
      if (!toolId) {
        setNotice("Saving this tool…");
        const saved = await fetch(publicPath("/api/tools/mine"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed),
        });
        const kept = (await saved.json().catch(() => null)) as { id?: string; error?: string } | null;
        if (!saved.ok || !kept?.id) {
          setNotice(kept?.error ?? "That tool could not be kept.");
          personal.setError(kept?.error ?? "That tool could not be kept.");
          return;
        }
        window.location.assign(publicPath(`/tools/mine/${kept.id}`));
        return;
      }
      setNotice("Saving this change…");
      const saved = await fetch(publicPath(`/api/tools/mine/${toolId}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "replace", ...parsed }),
      });
      const kept = (await saved.json().catch(() => null)) as { error?: string } | null;
      if (!saved.ok) {
        setNotice("");
        personal.setError(kept?.error ?? "That tool could not be changed.");
        return;
      }
      window.location.assign(publicPath(`/tools/mine/${toolId}`));
    } catch {
      setNotice("That description could not be turned into a tool.");
      personal.setError("That description could not be turned into a tool.");
    } finally {
      personal.setBusy(false);
    }
  }

  async function onAccept() {
    if (!proposal) return;
    personal.setBusy(true);
    personal.setError("");
    const path = toolId ? `/api/tools/mine/${toolId}` : "/api/tools/mine";
    const response = await fetch(publicPath(path), {
      method: toolId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toolId ? { intent: "replace", ...proposal } : proposal),
    });
    const body = (await response.json().catch(() => null)) as { id?: string; error?: string } | null;
    if (!response.ok || (toolId ? !body : !body?.id)) {
      personal.setError(body?.error ?? "That tool could not be kept.");
      personal.setBusy(false);
      return;
    }
    window.location.assign(publicPath(toolId ? `/tools/mine/${toolId}` : `/tools/mine/${body?.id}`));
  }

  if (!schoolRun && !personal.unlocked) {
    return (
      <form onSubmit={personal.unlock}>
        <p>Enter the password you use to sign in. This browser uses it to open your keys and does not send it to Teatime.</p>
        <label>
          Password
          <input type="password" value={personal.password} onChange={(event) => personal.setPassword(event.target.value)} required />
        </label>
        {personal.error ? <p className="error">{personal.error}</p> : null}
        <button type="submit" disabled={personal.busy}>
          {personal.busy ? "Unlocking…" : "Unlock"}
        </button>
      </form>
    );
  }

  return (
    <>
      {!schoolRun && providerConnections.length > 1 ? (
        <label>
          Key
          <select value={connection?.id ?? ""} onChange={(event) => setConnectionId(event.target.value)}>
            {providerConnections.map((item) => (
              <option key={item.id} value={item.id}>
                {providerLabel(item.provider)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {notice ? <p className="notice">{notice}</p> : null}
      {proposal ? (
        <div className="card">
          <h2>{proposal.name}</h2>
          <p>{proposal.explanation}</p>
          {proposal.fields.map((field) => (
            <label key={field.label}>
              {field.label}
              <input disabled placeholder={field.required ? "Required each time" : "Optional"} />
            </label>
          ))}
          <button type="button" disabled>
            {proposal.buttonLabel}
          </button>
          <div className="actions">
            <button type="button" onClick={() => void onAccept()} disabled={personal.busy}>
              {personal.busy ? "Saving…" : "Accept"}
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => {
                setProposal(null);
                setNotice(toolId ? "The tool stays as it was." : "Nothing was added.");
              }}
              disabled={personal.busy}
            >
              No thanks
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={onDescribe}>
          <label>
            {current ? "What should change?" : "What do you use an assistant for?"}
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={4} required />
          </label>
          {personal.error ? <p className="error">{personal.error}</p> : null}
          <button type="submit" disabled={personal.busy}>
            {personal.busy ? (current ? "Updating…" : "Preparing…") : current ? "Update the tool" : "Describe"}
          </button>
        </form>
      )}
    </>
  );
}

export function asksForMedia(text: string) {
  return /\b(picture|pictures|image|images|drawing|drawings|photo|photos|diagram|file|files|document|spreadsheet|powerpoint|slides)\b/i.test(text);
}

export async function requestToolDesign(input: {
  text: string;
  turns: DesignTurn[];
  current?: KeptTool;
  schoolRun: boolean;
  provider: string;
  openKey: () => Promise<string>;
  models: string[];
}): Promise<{ ok: true; raw: string; nextTurns: DesignTurn[] } | { ok: false; error: string }> {
  const nextTurns = [...input.turns, { role: "user" as const, content: input.text }];
  const conversation = [...nextTurns];
  let lastRaw = "";
  let lastError = "That description could not be turned into a tool.";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const messages = [{ role: "system" as const, content: designContext(input.current) }, ...conversation];
    try {
      const raw = await designOnce(input, messages);
      lastRaw = raw;
      const parsed = parseToolProposal(raw);
      if (parsed && parsed.kind !== "rejected") return { ok: true, raw, nextTurns };
    } catch (caught) {
      lastError = caught instanceof Error && caught.message ? caught.message : lastError;
    }
    if (attempt < 2) conversation.push({ role: "user", content: `That reply was not accepted. ${toolReplyFormat}` });
  }
  if (lastRaw) return { ok: true, raw: lastRaw, nextTurns };
  return { ok: false, error: lastError };
}

async function designOnce(
  input: { schoolRun: boolean; provider: string; openKey: () => Promise<string>; models: string[] },
  messages: { role: "system" | "user" | "assistant"; content: string }[],
) {
  if (input.schoolRun) {
    const response = await fetch(publicPath("/api/tools/mine/design"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: input.provider, messages }),
    });
    const body = (await response.json().catch(() => null)) as { text?: string; error?: string } | null;
    if (!response.ok || !body?.text) throw new Error(body?.error || "That description could not be turned into a tool.");
    return body.text;
  }
  const model = chooseModel(input.models, "low", capability.textGeneration);
  if (!model) throw new Error("This key cannot write a reply.");
  const apiKey = await input.openKey();
  const target = callTarget(input.provider, apiKey);
  return completeOpenAiStructured({
    apiKey: target.apiKey,
    model,
    baseUrl: target.baseUrl,
    schemaName: "tool_proposal",
    schema: toolProposalSchema,
    messages,
  });
}

function designContext(current?: KeptTool) {
  if (!current) return toolDesignInstruction;
  const fields = current.fields.map((field) => `${field.label}: ${field.required ? "required" : "optional"}`).join("; ");
  return [
    toolDesignInstruction,
    "The teacher already kept this tool. Their message is a change to it, so it is already understood.",
    "Apply the change. Do not ask them to confirm it, and do not ask whether they want it.",
    "The form shows two questions on a page, then the result. A page is not a question.",
    "If they ask to add a field, add that field. When they say it is optional, set required to false. Mention that field in the hidden instructions so the writer uses it.",
    "If they ask for one page, remove only questions they want removed. Copy every question name that stays, exactly. A question name is plain words. Never include braces, quotes, or commas from this data format in a name.",
    "Keep the name, button, explanation, fields, and hidden instructions they do not mention.",
    "Set understood to true and leave question empty. Ask a question only when the change asks for a picture or a file.",
    `Current name: ${current.name}`,
    `Current button: ${current.buttonLabel}`,
    `Current explanation: ${current.explanation}`,
    `Current fields: ${fields}`,
    "Current hidden instructions:",
    current.instructions,
  ].join("\n");
}
