"use client";

import {
  capability,
  chooseModel,
  completeOpenAiStructured,
  forgetVaultSecret,
  gradeOpenAiPapers,
  isPowerLevel,
  minimumLevel,
  ollamaModelId,
  openApiKey,
  readRememberedVaultSecret,
  VaultPasswordError,
  type PowerLevel,
} from "@teatime/client-ai";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { StoredConnection } from "../../keys/key-manager";
import { ModelInfo } from "../../../components/model-info";
import { PowerIncreaseDialog, type IncreaseChoice } from "../../../components/power-increase-dialog";
import { publicPath } from "../../../lib/public-path";
import { PowerLevelPicker } from "../../../components/power-level";
import { ToolWorkModal } from "../../../components/tool-trail";
import { useLiveKey } from "../../../components/key-dock";
import { rememberAccountPassword } from "../../../lib/browser-unlock";
import { gradingCopy, markStudentPrompt, readMarkSchemeFromReading, readMarkSchemePrompt } from "../../../lib/grading-copy";
import { collectMarks, localMarkPrompt, localRepairPrompt, sheetFromMarks } from "../../../lib/grading-local-marks";
import { downloadGradingDocument, gradingPreview } from "../../../lib/grading-docx";
import { fileHash, readGradingRecord, saveGradingRun, saveGradingScheme } from "../../../lib/grading-records";
import {
  blankSheetFromText,
  filledSheet,
  itemAt,
  gradedPaths,
  markForPath,
  markText,
  pathsThatDiffer,
  pdfProblem,
  scoresAgree,
  selectedSheet,
  selectionReady,
  type MarkChoice,
  type Sheet,
  type SheetItem,
} from "../../../lib/grading-sheet";
import { looseJson, scanPasses, transcribePdf } from "../../../lib/grading-ollama";
import { PdfReadError } from "../../../lib/read-pdf";
import { bindGradingLifetime, loadGradingVisit, saveGradingVisit, type GradingFile, type KeptPass } from "../../../lib/grading-visit";
import { OLD_KEY_MESSAGE } from "../../../lib/key-copy";
import { callTarget, providerLabel, type KeyOption } from "../../../lib/providers";
import { personalModelIds } from "../../../lib/prove-key";
import { usePowerLevel } from "../../../lib/use-power-level";

type CallResult =
  | { kind: "text"; text: string; model: string }
  | { kind: "increase"; level: PowerLevel }
  | { kind: "failed"; message: string }
  | { kind: "declined" };

const pages = [
  { id: "scheme", label: "Mark scheme" },
  { id: "work", label: "Student work" },
  { id: "marks", label: "Marks" },
];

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
  const [page, setPage] = useState(0);
  const [schemeHash, setSchemeHash] = useState<string | null>(null);
  const [workHash, setWorkHash] = useState<string | null>(null);
  const [markScheme, setMarkScheme] = useState<GradingFile | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [schemeReading, setSchemeReading] = useState<string | null>(null);
  const [student, setStudent] = useState<GradingFile | null>(null);
  const [passCount, setPassCount] = useState(3);
  const [passes, setPasses] = useState<KeptPass[]>([]);
  const [choices, setChoices] = useState<Record<string, MarkChoice>>({});
  const [notice, setNotice] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ resolve: (choice: IncreaseChoice) => void } | null>(null);
  const stopRef = useRef(false);
  const transcripts = useRef(new Map<string, string>());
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
      if (cancelled) return;
      if (visit?.sheet) {
        setSchemeHash(visit.schemeHash);
        setWorkHash(visit.workHash);
        setSheet(visit.sheet);
        setPassCount(visit.passCount);
        setPasses(visit.passes);
        setChoices(visit.choices);
        setSchemeReading(visit.schemeReading);
        setPage(visit.passes.length > 0 ? 2 : 1);
      }
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => bindGradingLifetime(), []);

  useEffect(() => {
    if (!loaded) return;
    void saveGradingVisit({ userId, schemeHash, workHash, sheet, passCount, passes, choices, schemeReading });
  }, [loaded, userId, schemeHash, workHash, sheet, passCount, passes, choices, schemeReading]);

  useEffect(() => {
    if (!loaded || !schemeHash || !sheet) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        const schemeOk = await saveGradingScheme(schemeHash, sheet);
        const runOk = workHash && passes.length > 0 ? await saveGradingRun(schemeHash, workHash, passes, choices, passCount) : true;
        if (!schemeOk || !runOk) setError(gradingCopy.couldNotSave);
      })();
    }, 400);
    return () => window.clearTimeout(timer);
  }, [loaded, schemeHash, workHash, sheet, passes, choices, passCount]);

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

  async function ollamaPaper(file: GradingFile, model: string, apiKey: string, baseUrl: string | undefined) {
    const saved = transcripts.current.get(file.dataUrl);
    if (saved) return saved;
    const text = await transcribePdf({
      dataUrl: file.dataUrl,
      filename: file.filename,
      apiKey,
      baseUrl,
      model,
      onProgress: (pageNumber, total, pass) => setNotice(gradingCopy.scanning(pageNumber, total, pass, scanPasses)),
      onSeen: () => void postUse("completed", model, null, null),
    });
    transcripts.current.set(file.dataUrl, text);
    return text;
  }

  async function callOllama(phase: "read" | "mark", _level: PowerLevel, scheme: GradingFile | null, work: GradingFile | null, blank: Sheet | null, task: string): Promise<CallResult> {
    const model = ollamaModelId;
    let reported = model;
    try {
      const secret = await readRememberedVaultSecret(userId);
      if (!secret || !connection) throw new Error("Enter your account password to open your keys on this browser.");
      const opened = await openApiKey(connection, secret);
      const target = callTarget(connection.provider, opened);
      const schemeText = scheme ? await ollamaPaper(scheme, model, target.apiKey, target.baseUrl) : schemeReading;
      if (!schemeText) return { kind: "failed", message: gradingCopy.chooseScheme };
      if (scheme) setSchemeReading(schemeText);
      const workText = phase === "mark" && work && blank ? await ollamaPaper(work, model, target.apiKey, target.baseUrl) : "";
      setNotice(task);
      const ask = (prompt: string) =>
        completeOpenAiStructured({
          apiKey: target.apiKey,
          baseUrl: target.baseUrl,
          model,
          messages: [
            { role: "system", content: "Return the requested JSON. Do not wrap it in a markdown code block." },
            { role: "user", content: prompt },
          ],
          schemaName: "marking_sheet",
          schema: { type: "object", additionalProperties: true },
        });
      if (phase === "read" || !blank) {
        const raw = await ask(readMarkSchemeFromReading(schemeText));
        reported = model;
        await postUse("completed", model, null, null);
        return { kind: "text", text: looseJson(raw), model };
      }
      const raw = await ask(localMarkPrompt(schemeText, workText, blank));
      await postUse("completed", model, null, null);
      const locked = filledSheet(looseJson(raw), blank);
      const placed = sheetFromMarks(blank, collectMarks(raw));
      let text = locked ? JSON.stringify(locked) : placed.text;
      if (!text && placed.missing.length > 0) {
        const repair = await ask(localRepairPrompt(placed.missing));
        await postUse("completed", model, null, null);
        text = sheetFromMarks(blank, [...collectMarks(raw), ...collectMarks(repair)]).text;
      }
      if (!text) return { kind: "failed", message: gradingCopy.unusedPass };
      reported = model;
      return { kind: "text", text, model };
    } catch (caught) {
      await postUse("failed", reported, null, null);
      if (caught instanceof VaultPasswordError) return { kind: "failed", message: OLD_KEY_MESSAGE };
      if (caught instanceof PdfReadError) return { kind: "failed", message: caught.message };
      return { kind: "failed", message: phase === "read" ? gradingCopy.unread : gradingCopy.unusedPass };
    }
  }

  async function callGrade(phase: "read" | "mark", level: PowerLevel, scheme: GradingFile | null, work: GradingFile | null, blank: Sheet | null, task: string): Promise<CallResult> {
    if (selected?.provider === "ollama") return callOllama(phase, level, scheme, work, blank, task);
    if (selected?.provider !== "openai") return { kind: "failed", message: gradingCopy.needsOpenAi };
    if (!scheme) return { kind: "failed", message: gradingCopy.chooseScheme };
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
    const response = await fetch(publicPath("/api/org/tools/grade"), {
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

  async function postUse(status: "completed" | "failed", model: string | null, inputTokens: number | null, outputTokens: number | null) {
    if (schoolRun || !connection) return;
    await fetch(publicPath("/api/org/tools/usage"), {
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

  async function withLevel(phase: "read" | "mark", scheme: GradingFile | null, work: GradingFile | null, blank: Sheet | null, level: PowerLevel, task: string) {
    let outcome = await callGrade(phase, level, scheme, work, blank, task);
    if (outcome.kind !== "increase") return { outcome, level };
    const accepted = await askIncrease();
    if (!accepted) return { outcome: { kind: "declined" } as CallResult, level };
    power.choose(outcome.level);
    level = outcome.level;
    outcome = await callGrade(phase, level, scheme, work, blank, task);
    if (outcome.kind === "increase") {
      return { outcome: { kind: "failed", message: phase === "read" ? gradingCopy.unread : gradingCopy.unusedPass } as CallResult, level };
    }
    return { outcome, level };
  }

  async function readScheme(file: GradingFile, hash: string, fresh = false) {
    setBusy(true);
    setError("");
    setNotes([]);
    setNotice(gradingCopy.reading);
    const outcome = (await withLevel("read", file, null, null, power.level, gradingCopy.reading)).outcome;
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
    setSchemeHash(hash);
    setSheet(blank);
    setStudent(null);
    setWorkHash(null);
    setPasses([]);
    setChoices({});
    setPage(1);
    setNotice(gradingCopy.ready);
    setBusy(false);
    if (!(await saveGradingScheme(hash, blank, fresh))) setError(gradingCopy.couldNotSave);
  }

  async function reevaluateScheme() {
    if (busy) return;
    if (!markScheme || !schemeHash) {
      setError(gradingCopy.chooseScheme);
      return;
    }
    transcripts.current.delete(markScheme.dataUrl);
    setSchemeReading(null);
    await readScheme(markScheme, schemeHash, true);
  }

  async function onScheme(file: File | null) {
    const picked = await chosenPdf(file);
    if ("error" in picked) {
      setError(picked.error);
      return;
    }
    setError("");
    setSchemeReading(null);
    const hash = await fileHash(picked.file.dataUrl);
    const saved = await readGradingRecord(hash);
    if (saved?.sheet) {
      setMarkScheme(picked.file);
      setSchemeHash(hash);
      setSheet(saved.sheet);
      setStudent(null);
      setWorkHash(null);
      setPasses([]);
      setChoices({});
      setNotes([]);
      setNotice("");
      setPage(1);
      return;
    }
    await readScheme(picked.file, hash);
  }

  async function onStudent(file: File | null) {
    const picked = await chosenPdf(file);
    if ("error" in picked) {
      setError(picked.error);
      return;
    }
    if (!schemeHash) return;
    setError("");
    const hash = await fileHash(picked.file.dataUrl);
    setStudent(picked.file);
    setWorkHash(hash);
    const saved = await readGradingRecord(schemeHash, hash);
    if (saved && saved.passes.length > 0) {
      setPasses(saved.passes);
      setChoices(saved.choices);
      setPassCount(saved.passCount >= 1 && saved.passCount <= 5 ? saved.passCount : passCount);
      setNotes([]);
      setNotice("");
      setPage(2);
      return;
    }
    setPasses([]);
    setChoices({});
    setNotes([]);
    setNotice(gradingCopy.ready);
  }

  async function onMark(replace = false) {
    if (!sheet || !student || !schemeHash || !workHash || busy) return;
    if (!markScheme && !(selected?.provider === "ollama" && schemeReading)) {
      setError(gradingCopy.chooseScheme);
      setPage(0);
      return;
    }
    const total = countRef.current;
    const previous = passes.slice();
    const previousChoices = choices;
    const savedChoices = replace ? {} : choices;
    setBusy(true);
    setError("");
    setNotes([]);
    stopRef.current = false;
    if (replace) {
      setPasses([]);
      setChoices({});
    }
    const kept = replace ? [] : previous.slice();
    let level = power.level;
    for (let index = 0; index < total; index += 1) {
      if (stopRef.current) break;
      setNotice(gradingCopy.marking(index + 1, total));
      const step = await withLevel("mark", markScheme, student, sheet, level, gradingCopy.marking(index + 1, total));
      level = step.level;
      if (step.outcome.kind === "declined") {
        if (replace && kept.length === 0) {
          setPasses(previous);
          setChoices(previousChoices);
        }
        setNotice("");
        setBusy(false);
        return;
      }
      if (step.outcome.kind !== "text") {
        setNotes((current) => [...current, step.outcome.kind === "failed" ? step.outcome.message : gradingCopy.unusedPass]);
        continue;
      }
      const filled = filledSheet(step.outcome.text, sheet);
      if (!filled) {
        setNotes((current) => [...current, gradingCopy.unusedPass]);
        continue;
      }
      kept.push({ sheet: filled, model: step.outcome.model });
      setPasses(kept.slice());
    }
    if (replace && kept.length === 0) {
      setPasses(previous);
      setChoices(previousChoices);
    }
    if (stopRef.current) setNotice(gradingCopy.stopped);
    else if (kept.length === 0) setNotice(gradingCopy.unmarked);
    else {
      setNotice("");
      setPage(2);
    }
    setBusy(false);
    if (kept.length > 0 && !(await saveGradingRun(schemeHash, workHash, kept, savedChoices, total))) setError(gradingCopy.couldNotSave);
  }

  async function reevaluateMarks() {
    if (busy) return;
    if (!student || !sheet || !schemeHash || !workHash) {
      setError(gradingCopy.chooseWork);
      setPage(1);
      return;
    }
    transcripts.current.delete(student.dataUrl);
    await onMark(true);
  }

  function openPage(target: number) {
    if (target > 0 && !sheet) return;
    if (target > 1 && passes.length < 1) return;
    setPage(target);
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
      <ToolWorkModal open={busy} task={notice || gradingCopy.reading} />
      <div className="tool-card">
        <div className="tool-steps">
          {pages.map((item, position) => (
            <button className="tool-step" key={item.id} type="button" onClick={() => openPage(position)}>
              <span>{item.label}</span>
              <b className={position < page ? "tool-bullet done" : position === page ? "tool-bullet now" : "tool-bullet"}>
                {position < page ? "✓" : position + 1}
              </b>
            </button>
          ))}
        </div>
        <div className="tool-window">
          <div className={page === 0 ? "tool-page is-on" : "tool-page"}>
            <KeyAndLevel
              schoolRun={schoolRun}
              providerConnections={providerConnections}
              connectionId={connection?.id ?? ""}
              onConnection={setConnectionId}
              level={power.level}
              onLevel={power.choose}
              disabled={busy || Boolean(pending)}
            />
            <label className="tool-field">
              <span className="tool-caption">Mark scheme</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  event.target.value = "";
                  void onScheme(file);
                }}
              />
            </label>
            {markScheme ? <p className="tool-blurb">{markScheme.filename}</p> : null}
            {sheet ? (
              <button className="quiet" type="button" disabled={busy} onClick={() => void reevaluateScheme()}>
                {gradingCopy.reevaluateScheme}
              </button>
            ) : null}
          </div>
          <div className={page === 1 ? "tool-page is-on" : "tool-page"}>
            <KeyAndLevel
              schoolRun={schoolRun}
              providerConnections={providerConnections}
              connectionId={connection?.id ?? ""}
              onConnection={setConnectionId}
              level={power.level}
              onLevel={power.choose}
              disabled={busy || Boolean(pending)}
            />
            <label className="tool-field">
              <span className="tool-caption">Passes</span>
              <select value={passCount} disabled={busy} onChange={(event) => setPassCount(Number(event.target.value))}>
                {[1, 2, 3, 4, 5].map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </select>
            </label>
            <label className="tool-field">
              <span className="tool-caption">Student work</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  event.target.value = "";
                  void onStudent(file);
                }}
              />
            </label>
            {student ? <p className="tool-blurb">{student.filename}</p> : null}
            {sheet && !markScheme && !schemeReading ? <p className="notice">{gradingCopy.chooseScheme}</p> : null}
            <p className="tool-blurb">A paper that was marked before opens with those passes. New passes are added to that record.</p>
            <button className="tool-go" type="button" disabled={busy || !student || !sheet} onClick={() => void onMark()}>
              {passes.length > 0 ? gradingCopy.addPasses : "Mark this work"}
            </button>
            {passes.length > 0 ? (
              <button className="quiet" type="button" disabled={busy || !student || !sheet} onClick={() => void reevaluateMarks()}>
                {gradingCopy.reevaluateMarks}
              </button>
            ) : null}
            {notes.map((note, index) => (
              <p key={`${note}-${index}`} className="notice">
                {note}
              </p>
            ))}
          </div>
          <div className={page === 2 ? "tool-page is-on" : "tool-page"}>
            {sheet && passes.length > 0 ? (
              <Review
                sheet={sheet}
                passes={passes}
                choices={choices}
                onChoice={(path, choice) => setChoices((current) => ({ ...current, [path]: choice }))}
                ready={selectedMarks}
                onDownload={(studentName) => selectedMarks && downloadGradingDocument(selectedMarks, downloadName(studentName))}
                onMore={() => setPage(1)}
                onReevaluate={() => void reevaluateMarks()}
              />
            ) : (
              <p className="tool-blurb">Mark a student's work to see the results.</p>
            )}
          </div>
        </div>
        {error ? <p className="error">{error}</p> : null}
        {notice && !busy ? <p className="notice">{notice}</p> : null}
      </div>
    </>
  );
}

function KeyAndLevel({
  schoolRun,
  providerConnections,
  connectionId,
  onConnection,
  level,
  onLevel,
  disabled,
}: {
  schoolRun: boolean;
  providerConnections: StoredConnection[];
  connectionId: string;
  onConnection: (id: string) => void;
  level: PowerLevel;
  onLevel: (level: PowerLevel) => void;
  disabled: boolean;
}) {
  return (
    <>
      {!schoolRun && providerConnections.length > 1 ? (
        <label className="tool-field">
          <span className="tool-caption">Key</span>
          <select value={connectionId} onChange={(event) => onConnection(event.target.value)} disabled={disabled}>
            {providerConnections.map((item) => (
              <option key={item.id} value={item.id}>
                {providerLabel(item.provider)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <PowerLevelPicker value={level} onChange={onLevel} disabled={disabled} />
    </>
  );
}

function Review({
  sheet,
  passes,
  choices,
  onChoice,
  ready,
  onDownload,
  onMore,
  onReevaluate,
}: {
  sheet: Sheet;
  passes: KeptPass[];
  choices: Record<string, MarkChoice>;
  onChoice: (path: string, choice: MarkChoice) => void;
  ready: Sheet | null;
  onDownload: (studentName: string) => void;
  onMore: () => void;
  onReevaluate: () => void;
}) {
  const [askingName, setAskingName] = useState(false);
  const sheets = passes.map((pass) => pass.sheet);
  const differed = new Set(pathsThatDiffer(sheet, sheets));
  return (
    <div className="grading-review">
      {askingName && ready ? (
        <StudentNameDialog
          onCancel={() => setAskingName(false)}
          onDownload={(studentName) => {
            setAskingName(false);
            onDownload(studentName);
          }}
        />
      ) : null}
      {differed.size > 0 ? (
        <>
          <h2>{gradingCopy.differed}</h2>
          <QuestionList items={sheet.questions} prefix="" differed={differed} onlyDiffered passes={passes} choices={choices} onChoice={onChoice} />
        </>
      ) : null}
      {gradedPaths(sheet.questions).some((path) => !differed.has(path)) ? (
        <>
          <h2>{gradingCopy.agreed}</h2>
          <QuestionList items={sheet.questions} prefix="" differed={differed} onlyDiffered={false} passes={passes} choices={choices} onChoice={onChoice} />
        </>
      ) : null}
      {ready ? (
        <>
          <label className="tool-field">
            <span className="tool-caption">{gradingCopy.chosenMarks}</span>
            <textarea readOnly value={gradingPreview(ready)} rows={12} />
          </label>
          <button type="button" className="tool-go" onClick={() => setAskingName(true)}>
            Download Word document
          </button>
        </>
      ) : (
        <p className="notice">{gradingCopy.chooseMarks}</p>
      )}
      <button type="button" className="quiet" onClick={onMore}>
        Add more passes
      </button>
      <button type="button" className="quiet" onClick={onReevaluate}>
        {gradingCopy.reevaluateMarks}
      </button>
    </div>
  );
}

function downloadName(studentName: string) {
  const cleaned = studentName.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
  return `First Pass Marking - ${cleaned}.docx`;
}

function StudentNameDialog({ onCancel, onDownload }: { onCancel: () => void; onDownload: (studentName: string) => void }) {
  const [studentName, setStudentName] = useState("");
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);
  function submit(event: FormEvent) {
    event.preventDefault();
    const name = studentName.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim();
    if (!name) return;
    onDownload(name);
  }
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <form className="modal" role="dialog" aria-modal="true" aria-labelledby="student-name-title" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <h2 id="student-name-title">Student name</h2>
        <label className="tool-field">
          <span className="tool-caption">Student name</span>
          <input autoFocus value={studentName} onChange={(event) => setStudentName(event.target.value)} required />
        </label>
        <div className="row-actions">
          <button type="submit">Download</button>
          <button className="quiet" type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

function QuestionList({
  items,
  prefix,
  differed,
  onlyDiffered,
  passes,
  choices,
  onChoice,
}: {
  items: SheetItem[];
  prefix: string;
  differed: Set<string>;
  onlyDiffered: boolean;
  passes: KeptPass[];
  choices: Record<string, MarkChoice>;
  onChoice: (path: string, choice: MarkChoice) => void;
}) {
  const visible = items.some((item, index) => shows(prefix ? `${prefix}/${index}` : String(index), item, differed, onlyDiffered));
  if (!visible) return null;
  return (
    <ol className="grading-paper">
      {items.map((item, index) => {
        const path = prefix ? `${prefix}/${index}` : String(index);
        if (!shows(path, item, differed, onlyDiffered)) return null;
        const section = Boolean(item.sub_questions?.length);
        const uncertain = !section && differed.has(path);
        const choice = choices[path];
        const scores = passes.map((pass) => itemAt(pass.sheet, path)?.score ?? null);
        const agreed = !section && scoresAgree(scores);
        return (
          <li key={path}>
            <p>
              <strong>{item.question}</strong>
              {section ? "" : ` — maximum ${markText(item.max_score)}`}
              {agreed && scores[0] !== null ? ` — ${markText(scores[0])}` : ""}
            </p>
            {uncertain ? (
              <div className="grading-choices">
                {passes.map((pass, passIndex) => {
                  const score = itemAt(pass.sheet, path)?.score;
                  return (
                    <label key={passIndex}>
                      <input
                        type="radio"
                        name={`mark-${path}`}
                        checked={choice?.source === "pass" && choice.index === passIndex}
                        onChange={() => onChoice(path, { source: "pass", index: passIndex })}
                      />
                      {` Pass ${passIndex + 1}: ${score === null || score === undefined ? "—" : markText(score)}`}
                      <ModelInfo model={pass.model} />
                      <span>{itemAt(pass.sheet, path)?.justification ?? ""}</span>
                    </label>
                  );
                })}
                <label>
                  <input
                    type="radio"
                    name={`mark-${path}`}
                    checked={choice?.source === "written"}
                    onChange={() =>
                      onChoice(path, {
                        source: "written",
                        score: choice?.source === "written" ? choice.score : 0,
                        justification: choice?.source === "written" ? choice.justification : "",
                      })
                    }
                  />
                  {gradingCopy.writeMark}
                </label>
                {choice?.source === "written" ? (
                  <>
                    <label>
                      <span className="tool-caption">{gradingCopy.ownMark}</span>
                      <input
                        type="number"
                        min={0}
                        max={item.max_score}
                        step="0.5"
                        value={choice.score}
                        onChange={(event) =>
                          onChoice(path, { source: "written", score: Number(event.target.value), justification: choice.justification })
                        }
                      />
                    </label>
                    <label>
                      <span className="tool-caption">{gradingCopy.ownNote}</span>
                      <textarea
                        value={choice.justification}
                        onChange={(event) => onChoice(path, { source: "written", score: choice.score, justification: event.target.value })}
                      />
                    </label>
                  </>
                ) : null}
              </div>
            ) : agreed ? (
              <p>{itemAt(passes[0].sheet, path)?.justification ?? ""}</p>
            ) : null}
            {item.sub_questions?.length ? (
              <QuestionList
                items={item.sub_questions}
                prefix={path}
                differed={differed}
                onlyDiffered={onlyDiffered}
                passes={passes}
                choices={choices}
                onChoice={onChoice}
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function shows(path: string, item: SheetItem, differed: Set<string>, onlyDiffered: boolean) {
  if (item.sub_questions?.length) {
    return gradedPaths(item.sub_questions, path).some((child) => (onlyDiffered ? differed.has(child) : !differed.has(child)));
  }
  return onlyDiffered ? differed.has(path) : !differed.has(path);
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
  const comma = dataUrl.indexOf(",");
  const normalized = comma < 0 ? dataUrl : `data:application/pdf;base64,${dataUrl.slice(comma + 1)}`;
  const problem = pdfProblem(normalized);
  if (problem) return { error: problem };
  return { file: { filename: file.name.split(/[/\\]/).pop() || "paper.pdf", dataUrl: normalized } };
}
