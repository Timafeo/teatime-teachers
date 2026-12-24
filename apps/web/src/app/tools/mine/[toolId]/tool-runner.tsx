"use client";

import { useState } from "react";
import { VaultPasswordError, type PowerLevel } from "@teatime/client-ai";
import { useLiveKey } from "../../../../components/key-dock";
import { Markdown } from "../../../../components/markdown";
import { ModelInfo } from "../../../../components/model-info";
import { PowerIncreaseDialog, type IncreaseChoice } from "../../../../components/power-increase-dialog";
import { PowerLevelPicker } from "../../../../components/power-level";
import { mergeTrail, ToolWorkModal, workPhrase, type TrailItem } from "../../../../components/tool-trail";
import { executeWorkflow } from "../../../../lib/execute-workflow";
import { publicPath } from "../../../../lib/public-path";
import { callTarget, type KeyOption } from "../../../../lib/providers";
import { customWorkflow } from "../../../../lib/tool-steps";
import { usePersonalModels } from "../../../../lib/use-personal-models";
import { usePowerLevel } from "../../../../lib/use-power-level";
import type { StoredConnection } from "../../../keys/key-manager";
import { ToolDesigner } from "../designer";
import { ToolWizard, type ToolStep } from "../../../../components/tool-wizard";

type Field = { id: string; label: string; required: boolean };

export function ToolRunner({
  userId,
  loginSalt,
  vaultSalt,
  connections,
  keyOptions,
  selectedKey,
  tool,
}: {
  userId: string;
  loginSalt: string;
  vaultSalt: string;
  connections: StoredConnection[];
  keyOptions: KeyOption[];
  selectedKey: string;
  tool: {
    id: string;
    name: string;
    buttonLabel: string;
    explanation: string;
    instructions: string;
    fields: Field[];
  };
}) {
  const power = usePowerLevel(userId, `custom:${tool.id}`);
  const keyId = useLiveKey(selectedKey, keyOptions);
  const [connectionId, setConnectionId] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState("");
  const [outputModel, setOutputModel] = useState<string | null>(null);
  const [trail, setTrail] = useState<TrailItem[]>([]);
  const [pending, setPending] = useState<{ resolve: (choice: IncreaseChoice) => void; question?: string } | null>(null);
  const selected = keyOptions.find((option) => option.id === keyId) ?? keyOptions[0];
  const providerConnections = connections.filter((item) => item.provider === selected?.provider);
  const connection = providerConnections.find((item) => item.id === connectionId) ?? providerConnections[0];
  const schoolRun = selected?.source === "school";
  const personal = usePersonalModels({ userId, loginSalt, vaultSalt, connection: schoolRun ? undefined : connection });

  async function onRun(event: React.FormEvent) {
    event.preventDefault();
    const missing = tool.fields.find((field) => field.required && !values[field.id]?.trim());
    if (missing) {
      personal.setError(`${missing.label} is needed.`);
      return;
    }
    personal.setBusy(true);
    personal.setError("");
    setOutput("");
    setOutputModel(null);
    setTrail([]);
    try {
      const opened = schoolRun ? "" : await personal.openKey();
      const target = schoolRun ? null : callTarget(selected?.provider ?? "openai", opened);
      const caller = schoolRun
        ? null
        : {
            apiKey: target!.apiKey,
            baseUrl: target!.baseUrl,
            models: personal.models,
            connectionId: connection?.id ?? null,
            usagePath: `/api/tools/mine/${tool.id}/usage`,
          };
      const outcome = await executeWorkflow({
        workflow: customWorkflow(tool.instructions, tool.fields),
        toolId: tool.id,
        answers: values,
        level: power.level,
        provider: selected?.provider ?? "openai",
        endpoint: "/api/tools/mine/run",
        personal: caller,
        onStart: () => setRunning(true),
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
      setOutputModel(null);
      personal.setError(
        caught instanceof VaultPasswordError
          ? "Enter your account password to open your keys on this browser."
          : caught instanceof Error
            ? caught.message
            : "The result could not be written.",
      );
    } finally {
      personal.setBusy(false);
      setRunning(false);
    }
  }

  if (!schoolRun && !personal.unlocked) {
    return (
      <div className="tool-card">
        <form onSubmit={personal.unlock}>
          <p>Enter the password you use to sign in. This browser uses it to open your keys and does not send it to Teatime.</p>
          <label className="tool-field">
            <span className="tool-caption">Password</span>
            <input type="password" value={personal.password} onChange={(event) => personal.setPassword(event.target.value)} required />
          </label>
          {personal.error ? <p className="error">{personal.error}</p> : null}
          <button className="tool-go" type="submit" disabled={personal.busy}>
            {personal.busy ? "Unlocking…" : "Unlock"}
          </button>
        </form>
      </div>
    );
  }

  const groups: Field[][] = [];
  for (let start = 0; start < tool.fields.length; start += 2) groups.push(tool.fields.slice(start, start + 2));
  const levelPicker = (
    <>
      <PowerLevelPicker value={power.level} onChange={power.choose} disabled={running || Boolean(pending)} />
      {personal.error && !running ? <p className="error">{personal.error}</p> : null}
    </>
  );
  const fieldPages: ToolStep[] = groups.map((group, index) => ({
    id: `fields-${index}`,
    label: group[0].label.length > 16 ? `${group[0].label.slice(0, 14)}…` : group[0].label,
    content: (
      <>
        {group.map((field) => (
          <label className="tool-field" key={field.id}>
            <span className="tool-caption">
              {field.label}{" "}
              {field.required ? <span className="tool-required">required</span> : <span className="tool-optional">optional</span>}
            </span>
            <textarea
              name={`field-${field.id}`}
              value={values[field.id] ?? ""}
              onChange={(event) => setValues((current) => ({ ...current, [field.id]: event.target.value }))}
              rows={4}
              {...(field.required ? { "data-needed": "" } : {})}
            />
          </label>
        ))}
        {index === groups.length - 1 ? levelPicker : null}
      </>
    ),
  }));
  const pages: ToolStep[] = [
    ...(fieldPages.length > 0
      ? fieldPages
      : [
          {
            id: "setup",
            label: "Setup",
            content: levelPicker,
          },
        ]),
    {
      id: "result",
      label: "Result",
      content: (
        <>
          {personal.error ? <p className="error">{personal.error}</p> : null}
          {!running && output ? (
            <div className="tool-result">
              <ModelInfo model={outputModel} />
              <Markdown>{output}</Markdown>
            </div>
          ) : null}
        </>
      ),
    },
  ];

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
      <ToolWorkModal open={running} task={workPhrase(trail)} />
      <ToolWizard storageKey={`custom:${tool.id}:${userId}`} pages={pages} generating={running} onSubmit={onRun} />
    </>
  );
}

export function CustomToolSettings({
  userId,
  loginSalt,
  vaultSalt,
  connections,
  keyOptions,
  selectedKey,
  tool,
}: {
  userId: string;
  loginSalt: string;
  vaultSalt: string;
  connections: StoredConnection[];
  keyOptions: KeyOption[];
  selectedKey: string;
  tool: {
    id: string;
    name: string;
    buttonLabel: string;
    explanation: string;
    instructions: string;
    fields: Field[];
  };
}) {
  const keyId = useLiveKey(selectedKey, keyOptions);
  const [name, setName] = useState(tool.name);
  const [changing, setChanging] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const selected = keyOptions.find((option) => option.id === keyId) ?? keyOptions[0];
  const providerConnections = connections.filter((item) => item.provider === selected?.provider);
  const connection = providerConnections[0];
  const schoolRun = selected?.source === "school";
  const personal = usePersonalModels({ userId, loginSalt, vaultSalt, connection: schoolRun ? undefined : connection });

  async function onRename(event: React.FormEvent) {
    event.preventDefault();
    const next = name.trim();
    if (next.length < 2) {
      personal.setError("A tool needs a name.");
      return;
    }
    personal.setBusy(true);
    personal.setError("");
    const response = await fetch(publicPath(`/api/tools/mine/${tool.id}`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "rename", name: next }),
    });
    personal.setBusy(false);
    if (!response.ok) {
      personal.setError("That name could not be saved.");
      return;
    }
    window.location.assign(publicPath(`/tools/mine/${tool.id}`));
  }

  async function onRemove() {
    personal.setBusy(true);
    const response = await fetch(publicPath(`/api/tools/mine/${tool.id}`), { method: "DELETE" });
    if (!response.ok) {
      personal.setBusy(false);
      personal.setError("That tool could not be removed.");
      return;
    }
    window.location.assign(publicPath("/dashboard"));
  }

  return (
    <div className="tool-custom-settings">
      <form className="tool-rename" onSubmit={onRename}>
        <label>
          Name
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
        </label>
        <button type="submit" disabled={personal.busy}>
          Save name
        </button>
      </form>
      {personal.error ? <p className="error">{personal.error}</p> : null}
      {changing ? (
        <div className="tool-revise">
          <ToolDesigner
            userId={userId}
            loginSalt={loginSalt}
            vaultSalt={vaultSalt}
            connections={connections}
            keyOptions={keyOptions}
            selectedKey={keyId}
            toolId={tool.id}
            readyModels={personal.models}
            current={{
              name: tool.name,
              buttonLabel: tool.buttonLabel,
              explanation: tool.explanation,
              instructions: tool.instructions,
              fields: tool.fields.map((field) => ({ label: field.label, required: field.required })),
            }}
          />
          <button type="button" className="quiet" onClick={() => setChanging(false)}>
            Close
          </button>
        </div>
      ) : null}
      {confirming ? (
        <div className="tool-remove">
          <p>Remove this tool? It will be gone from your list.</p>
          <div className="tool-setting-actions">
            <button type="button" onClick={() => void onRemove()} disabled={personal.busy}>
              Remove it
            </button>
            <button type="button" className="quiet" onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </div>
        </div>
      ) : null}
      {!changing && !confirming ? (
        <div className="tool-setting-actions">
          <button type="button" className="quiet" onClick={() => setChanging(true)}>
            Change this tool
          </button>
          <button type="button" className="quiet" onClick={() => setConfirming(true)}>
            Remove this tool
          </button>
        </div>
      ) : null}
    </div>
  );
}
