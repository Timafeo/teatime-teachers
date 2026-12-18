"use client";

import {
  capability,
  chooseModel,
  forgetVaultSecret,
  gradeOpenAiPapers,
  isPowerLevel,
  minimumLevel,
  openApiKey,
  readRememberedVaultSecret,
  VaultPasswordError,
  type PowerLevel,
} from "@teatime/client-ai";
import { useEffect, useRef, useState } from "react";
import type { StoredConnection } from "../../keys/key-manager";
import { ModelInfo } from "../../../components/model-info";
import { PowerIncreaseDialog, type IncreaseChoice } from "../../../components/power-increase-dialog";
import { PowerLevelPicker } from "../../../components/power-level";
import { useLiveKey } from "../../../components/key-dock";
import { rememberAccountPassword } from "../../../lib/browser-unlock";
import { gradingCopy, markStudentPrompt, readMarkSchemePrompt } from "../../../lib/grading-copy";
import { downloadGradingDocument } from "../../../lib/grading-docx";
import {
  blankSheetFromText,
  chosenPass,
  filledSheet,
  itemAt,
  leafTotal,
  markText,
  pdfProblem,
  scoresAgree,
  selectedSheet,
  selectionReady,
  type Sheet,
  type SheetItem,
} from "../../../lib/grading-sheet";
import {
  bindGradingLifetime,
  loadGradingVisit,
  saveGradingVisit,
  type GradingFile,
  type KeptPass,
} from "../../../lib/grading-visit";
import { OLD_KEY_MESSAGE } from "../../../lib/key-copy";
import { callTarget, providerLabel, type KeyOption } from "../../../lib/providers";
import { personalModelIds } from "../../../lib/prove-key";
import { usePowerLevel } from "../../../lib/use-power-level";

type CallResult =
  | { kind: "text"; text: string; model: string }
  | { kind: "increase"; level: PowerLevel }
  | { kind: "failed"; message: string }
  | { kind: "declined" };

export function GradingForm({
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
  const power = usePowerLevel(userId, "ai-grading");
  const keyId = useLiveKey(selectedKey, keyOptions);
  const selected = keyOptions.find((option) => option.id === keyId) ?? keyOptions[0];
  const schoolRun = selected?.source === "school";
  const providerConnections = connections.filter((item) => item.provider === selected?.provider);
  const connection = providerConnections.find((item) => item.id === connectionId) ?? providerConnections[0];
  const [models, setModels] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [markScheme, setMarkScheme] = useState<GradingFile | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [student, setStudent] = useState<GradingFile | null>(null);
  const [passCount, setPassCount] = useState(3);
  const [passes, setPasses] = useState<KeptPass[]>([]);
  const [choices, setChoices] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<GradingFile | null>(null);
  const [pending, setPending] = useState<{ resolve: (choice: IncreaseChoice) => void } | null>(null);
  const stopRef = useRef(false);
  const countRef = useRef(passCount);
  countRef.current = passCount;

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
        if (!connection) return;
        const apiKey = await openApiKey(connection, secret);
        const result = await personalModelIds(connection.provider, apiKey);
        if (!result.ok) throw new Error(result.message);
        if (!cancelled) setModels(result.ids);
      } catch (caught) {
        if (cancelled) return;
        if (caught instanceof VaultPasswordError) {
          await forgetVaultSecret(userId);
          setUnlocked(false);
          setError("Enter your account password to open your keys on this browser.");
        } else {
          setError(caught instanceof Error ? caught.message : "Could not load models.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, connection, schoolRun]);

  useEffect(() => {
    let cancelled = false;
    void loadGradingVisit(userId).then((visit) => {
      if (cancelled || !visit) {
        if (!cancelled) setLoaded(true);
        return;
      }
      setMarkScheme(visit.markScheme);
      setSheet(visit.sheet);
      setStudent(visit.student);
      setPassCount(visit.passCount >= 1 && visit.passCount <= 5 ? visit.passCount : 3);
      setPasses(visit.passes);
      setChoices(visit.choices);
      if (visit.sheet && visit.passes.length === 0) setNotice(gradingCopy.ready);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => bindGradingLifetime(), []);

  useEffect(() => {
    if (!loaded) return;
    void saveGradingVisit({ userId, markScheme, sheet, student, passCount, passes, choices });
  }, [loaded, userId, markScheme, sheet, student, passCount, passes, choices]);

  async function onUnlock(event: React.FormEvent) {
    event.preventDefault();
    if (!connection) return;
    setBusy(true);
    setError("");
    try {
      const secret = await rememberAccountPassword(userId, password, loginSalt, vaultSalt);
      setUnlocked(true);
      const apiKey = await openApiKey(connection, secret);
      const result = await personalModelIds(connection.provider, apiKey);
      if (!result.ok) throw new Error(result.message);
      setModels(result.ids);
    } catch (caught) {
      setError(caught instanceof VaultPasswordError ? OLD_KEY_MESSAGE : caught instanceof Error ? caught.message : "Could not unlock.");
    } finally {
      setBusy(false);
    }
  }

  function askIncrease() {
    return new Promise<boolean>((resolve) => {
      setPending({
        resolve: (choice) => {
          setPending(null);
          resolve(choice === "yes");
        },
      });
    });
  }

  async function postUse(status: "completed" | "failed", model: string | null, inputTokens: number | null, outputTokens: number | null) {
    if (schoolRun || !connection) return;
    await fetch("/api/org/tools/usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        toolId: "ai-grading",
        provider: connection.provider,
        connectionId: connection.id,
        model,
        inputTokens,
        outputTokens,
        status,
      }),
    }).catch(() => undefined);
  }

  async function callGrade(phase: "read" | "mark", level: PowerLevel, scheme: GradingFile, work: GradingFile | null, blank: Sheet | null): Promise<CallResult> {
    if (selected?.provider !== "openai") return { kind: "failed", message: gradingCopy.needsOpenAi };
    if (!schoolRun) {
      const model = chooseModel(models, level, capability.fileGeneration);
      if (!model) {
        const cover = minimumLevel(models, capability.fileGeneration);
        if (!cover) return { kind: "failed", message: gradingCopy.unread };
        return { kind: "increase", level: cover };
      }
      try {
        const secret = await readRememberedVaultSecret(userId);
        if (!secret || !connection) throw new Error("Enter your account password to open your keys on this browser.");
        const opened = await openApiKey(connection, secret);
        const target = callTarget(connection.provider, opened);
        const files = [{ filename: "mark-scheme.pdf", mimeType: "application/pdf", dataUrl: scheme.dataUrl }];
        if (phase === "mark" && work) files.push({ filename: "student-work.pdf", mimeType: "application/pdf", dataUrl: work.dataUrl });
        const prompt = phase === "read" || !blank ? readMarkSchemePrompt() : markStudentPrompt(blank);
        const graded = await gradeOpenAiPapers({ apiKey: target.apiKey, model, prompt, files });
        await postUse("completed", graded.model, graded.inputTokens, graded.outputTokens);
        return { kind: "text", text: graded.text, model: graded.model };
      } catch (caught) {
        await postUse("failed", null, null, null);
        if (caught instanceof VaultPasswordError) return { kind: "failed", message: OLD_KEY_MESSAGE };
        return { kind: "failed", message: phase === "read" ? gradingCopy.unread : gradingCopy.unusedPass };
      }
    }
    const response = await fetch("/api/org/tools/grade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phase,
        provider: "openai",
        level,
        markScheme: { filename: scheme.filename, dataUrl: scheme.dataUrl },
        ...(phase === "mark" && work && blank ? { studentWork: { filename: work.filename, dataUrl: work.dataUrl }, sheet: blank } : {}),
      }),
    });
    const body = (await response.json().catch(() => null)) as { text?: unknown; model?: unknown; level?: unknown; error?: unknown; increase?: unknown } | null;
    if (response.status === 409 && body?.increase === true && isPowerLevel(typeof body.level === "string" ? body.level : null)) {
      return { kind: "increase", level: body.level as PowerLevel };
    }
    if (!response.ok || typeof body?.text !== "string") {
      const message = typeof body?.error === "string" ? body.error : phase === "read" ? gradingCopy.unread : gradingCopy.unusedPass;
      return { kind: "failed", message };
    }
    return { kind: "text", text: body.text, model: typeof body.model === "string" ? body.model : "" };
  }

  async function withLevel(phase: "read" | "mark", scheme: GradingFile, work: GradingFile | null, blank: Sheet | null, level: PowerLevel) {
    let outcome = await callGrade(phase, level, scheme, work, blank);
    if (outcome.kind !== "increase") return { outcome, level };
    const accepted = await askIncrease();
    if (!accepted) return { outcome: { kind: "declined" } as CallResult, level };
    power.choose(outcome.level);
    level = outcome.level;
    outcome = await callGrade(phase, level, scheme, work, blank);
    if (outcome.kind === "increase") {
      return { outcome: { kind: "failed", message: phase === "read" ? gradingCopy.unread : gradingCopy.unusedPass } as CallResult, level };
    }
    return { outcome, level };
  }

  async function readScheme(file: GradingFile) {
    setBusy(true);
    setError("");
    setNotes([]);
    setNotice(gradingCopy.reading);
    stopRef.current = false;
    const outcome = (await withLevel("read", file, null, null, power.level)).outcome;
    if (outcome.kind === "declined") {
      setNotice("");
      setBusy(false);
      return;
    }
    if (outcome.kind !== "text") {
      setNotice("");
      setError(outcome.kind === "failed" ? outcome.message : gradingCopy.unread);
      setBusy(false);
      return;
    }
    const blank = blankSheetFromText(outcome.text);
    if (!blank) {
      setNotice("");
      setError(gradingCopy.unread);
      setBusy(false);
      return;
    }
    setMarkScheme(file);
    setSheet(blank);
    setPasses([]);
    setChoices({});
    setNotice(gradingCopy.ready);
    setBusy(false);
  }

  async function onScheme(fileList: FileList | null) {
    const picked = await chosenPdf(fileList?.[0] ?? null);
    if ("error" in picked) {
      setError(picked.error);
      return;
    }
    setError("");
    if (sheet || passes.length > 0) {
      setConfirming(picked.file);
      return;
    }
    await readScheme(picked.file);
  }

  async function onStudent(fileList: FileList | null) {
    const picked = await chosenPdf(fileList?.[0] ?? null);
    if ("error" in picked) {
      setError(picked.error);
      return;
    }
    setError("");
    setStudent(picked.file);
    setPasses([]);
    setChoices({});
    setNotes([]);
    if (sheet) setNotice(gradingCopy.ready);
  }

  async function onMark() {
    if (!markScheme || !sheet || !student || busy) return;
    const total = countRef.current;
    setBusy(true);
    setError("");
    setNotes([]);
    stopRef.current = false;
    const kept: KeptPass[] = [];
    let level = power.level;
    let replaced = false;
    for (let index = 0; index < total; index += 1) {
      if (stopRef.current) break;
      setNotice(gradingCopy.marking(index + 1, total));
      const step = await withLevel("mark", markScheme, student, sheet, level);
      level = step.level;
      if (step.outcome.kind === "declined") {
        setNotice("");
        setBusy(false);
        return;
      }
      if (!replaced) {
        replaced = true;
        setPasses([]);
        setChoices({});
      }
      if (step.outcome.kind !== "text") {
        setNotes((current) => [...current, gradingCopy.unusedPass]);
        continue;
      }
      const filled = filledSheet(step.outcome.text, sheet);
      if (!filled) {
        setNotes((current) => [...current, gradingCopy.unusedPass]);
        continue;
      }
      kept.push({ sheet: filled, model: step.outcome.model });
      setPasses(kept.slice());
      setChoices({});
    }
    if (stopRef.current) setNotice(gradingCopy.stopped);
    else if (kept.length === 0) setNotice(gradingCopy.unmarked);
    else setNotice("");
    setBusy(false);
  }

  if (!loaded) return <p className="notice">Opening the tool.</p>;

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

  const sheets = passes.map((pass) => pass.sheet);
  const selectedMarks = sheet && selectionReady(sheet, sheets, choices) ? selectedSheet(sheet, sheets, choices) : null;

  return (
    <>
      {pending ? (
        <PowerIncreaseDialog
          kinds={["file"]}
          offerContinue={false}
          offerIncrease
          question={gradingCopy.increase}
          onChoose={(choice) => pending.resolve(choice)}
        />
      ) : null}
      <div className="tool-card">
        {!schoolRun && providerConnections.length > 1 ? (
          <label className="tool-field">
            <span className="tool-caption">Key</span>
            <select value={connection?.id ?? ""} onChange={(event) => setConnectionId(event.target.value)} disabled={busy}>
              {providerConnections.map((item) => (
                <option key={item.id} value={item.id}>
                  {providerLabel(item.provider)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <PowerLevelPicker value={power.level} onChange={power.choose} disabled={busy || Boolean(pending)} />
        <label className="tool-field">
          <span className="tool-caption">Mark scheme</span>
          <input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={(event) => void onScheme(event.target.files)} />
        </label>
        {markScheme ? <p>{markScheme.filename}</p> : null}
        {confirming ? (
          <div>
            <p>{gradingCopy.replaceScheme}</p>
            <button
              type="button"
              className="tool-go"
              onClick={() => {
                const next = confirming;
                setConfirming(null);
                void readScheme(next);
              }}
            >
              Replace
            </button>
            <button type="button" className="quiet" onClick={() => setConfirming(null)}>
              Cancel
            </button>
          </div>
        ) : null}
        {notice ? <p className="notice">{notice}</p> : null}
        {notes.map((note, index) => (
          <p key={`${note}-${index}`} className="notice">
            {note}
          </p>
        ))}
        {error ? <p className="error">{error}</p> : null}
        {sheet ? <Paper items={sheet.questions} prefix="" passes={passes} choices={choices} onChoose={(path, index) => setChoices((current) => ({ ...current, [path]: index }))} /> : null}
        {sheet ? (
          <>
            <label className="tool-field">
              <span className="tool-caption">Passes</span>
              <select
                value={passCount}
                disabled={busy}
                onChange={(event) => setPassCount(Number(event.target.value))}
              >
                {[1, 2, 3, 4, 5].map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </select>
            </label>
            <label className="tool-field">
              <span className="tool-caption">Student work</span>
              <input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={(event) => void onStudent(event.target.files)} />
            </label>
            {student ? <p>{student.filename}</p> : null}
            <button className="tool-go" type="button" disabled={busy || !student} onClick={() => void onMark()}>
              Mark this work
            </button>
            {busy ? (
              <button type="button" className="quiet" onClick={() => (stopRef.current = true)}>
                Stop
              </button>
            ) : null}
          </>
        ) : null}
        {passes.length > 0 ? (
          <div>
            {passes.map((pass, index) => (
              <p key={index}>
                Pass {index + 1} <ModelInfo model={pass.model} />
              </p>
            ))}
            {selectedMarks ? (
              <p>
                Total: {markText(leafTotal(selectedMarks.questions, "score"))} / {markText(leafTotal(selectedMarks.questions, "max_score"))}
              </p>
            ) : (
              <p>{gradingCopy.chooseMarks}</p>
            )}
            <button type="button" className="tool-go" disabled={!selectedMarks} onClick={() => selectedMarks && downloadGradingDocument(selectedMarks)}>
              Download Word document
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}

function Paper({
  items,
  prefix,
  passes,
  choices,
  onChoose,
}: {
  items: SheetItem[];
  prefix: string;
  passes: KeptPass[];
  choices: Record<string, number>;
  onChoose: (path: string, index: number) => void;
}) {
  return (
    <ol className="grading-paper">
      {items.map((item, index) => {
        const path = prefix ? `${prefix}/${index}` : String(index);
        const scores = passes.map((pass) => itemAt(pass.sheet, path)?.score ?? null);
        const agreed = scoresAgree(scores);
        const picked = passes.length > 0 ? chosenPass(path, passes.map((pass) => pass.sheet), choices) : null;
        return (
          <li key={path}>
            <p>
              <strong>{item.question}</strong>
              {` — maximum ${markText(item.max_score)}`}
              {passes.length === 0 ? null : agreed ? ` — Same mark: ${markText(scores[0] as number)}` : " — Different marks"}
            </p>
            {passes.length > 0 && !agreed ? (
              <div className="grading-choices">
                {passes.map((pass, passIndex) => (
                  <label key={passIndex}>
                    <input type="radio" name={`mark-${path}`} checked={picked === passIndex} onChange={() => onChoose(path, passIndex)} />
                    {` Pass ${passIndex + 1}: ${scores[passIndex] === null ? "—" : markText(scores[passIndex] as number)}`}
                  </label>
                ))}
              </div>
            ) : null}
            {passes.length > 0 ? (
              <details>
                <summary>Justifications</summary>
                {passes.map((pass, passIndex) => (
                  <p key={passIndex}>{`Pass ${passIndex + 1}: ${itemAt(pass.sheet, path)?.justification ?? ""}`}</p>
                ))}
              </details>
            ) : null}
            {item.sub_questions?.length ? (
              <Paper items={item.sub_questions} prefix={path} passes={passes} choices={choices} onChoose={onChoose} />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

async function chosenPdf(file: File | null): Promise<{ file: GradingFile } | { error: string }> {
  if (!file || !file.name.toLowerCase().endsWith(".pdf")) return { error: gradingCopy.needsPdf };
  if (file.size < 1) return { error: gradingCopy.emptyFile };
  if (file.size > 5_500_000) return { error: gradingCopy.tooLarge };
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error(gradingCopy.needsPdf));
    reader.readAsDataURL(file);
  });
  const problem = pdfProblem(dataUrl);
  if (problem) return { error: problem };
  return { file: { filename: file.name.split(/[/\\]/).pop() || "paper.pdf", dataUrl } };
}
