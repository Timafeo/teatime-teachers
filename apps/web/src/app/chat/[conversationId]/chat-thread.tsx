"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  capability,
  chatNameInstruction,
  chatNameSchema,
  chooseModel,
  completeOpenAiStructured,
  chooseOpenAiFiles,
  editOpenAiImage,
  labelOpenAiFile,
  generateOpenAiFile,
  generateOpenAiImage,
  levelCovering,
  preferEditModel,
  seeOpenAiPictures,
  minimumLevel,
  openApiKey,
  parseChatName,
  orchestratorInstruction,
  orchestratorJsonSchema,
  parseOrchestratorDecision,
  readOpenAiFiles,
  streamOpenAiChat,
  VaultPasswordError,
  type ChatTurn,
  type OrchestratorPart,
  type PartKind,
  type PowerLevel,
} from "@teatime/client-ai";
import { classifyPictureRequest, conversationFiles, conversationText, conversationTranscript, conversationTurns, earlierFileCandidates, filePrompt, filesForRead, latestMessageFiles, latestTeacherFiles, readableFileText, routingBrief, sourcePictures, type SourcePicture } from "../../../lib/chat-context";
import { connectOpenAiLive, connectSchoolLive, spokenHistory, type LiveSession } from "../../../lib/live-voice";
import { publicPath } from "../../../lib/public-path";
import { useChatTitle } from "../chat-frame";
import { ChatAttach } from "../../../components/file-attach";
import { useLiveKey } from "../../../components/key-dock";
import { ModelInfo } from "../../../components/model-info";
import { PowerIncreaseDialog, type IncreaseChoice } from "../../../components/power-increase-dialog";
import { PowerLevelPicker } from "../../../components/power-level";
import type { StoredConnection } from "../../keys/key-manager";
import { Markdown } from "../../../components/markdown";
import { OLD_KEY_MESSAGE } from "../../../lib/key-copy";
import { readOrgChatStream } from "../../../lib/org-stream";
import { isOfficeFile, OfficeReadError, readOfficePieces } from "../../../lib/read-office";
import { documentReading, PdfReadError, readPdfPages, type PdfPageReading } from "../../../lib/read-pdf";
import { asksForPictureOrFile, callTarget, type KeyOption } from "../../../lib/providers";
import { personalModelIds } from "../../../lib/prove-key";
import type { TeacherAttachment } from "../../../lib/teacher-files";
import { chatToolId, usePowerLevel } from "../../../lib/use-power-level";
import { useVault } from "../../../lib/use-vault";

export type ChatPart = {
  id?: string;
  kind: string;
  text: string;
  mimeType: string | null;
  filename: string | null;
  fileLabel?: string | null;
  fileReading?: string | null;
};

export type ChatMessage = {
  id: string;
  authorType: string;
  model?: string | null;
  when?: string;
  parts: ChatPart[];
};

function messageWhen() {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date());
}

function explain(caught: unknown) {
  const message =
    caught instanceof VaultPasswordError
      ? OLD_KEY_MESSAGE
      : caught instanceof Error
        ? caught.message
        : "The chatbot could not reply.";
  return message.replace(/sk-[A-Za-z0-9_-]+/g, "sk-[redacted]").slice(0, 280);
}

const partCapability: Record<PartKind, (typeof capability)[keyof typeof capability]> = {
  reply: capability.textGeneration,
  picture: capability.imageGeneration,
  file: capability.fileGeneration,
};

const EARLIER_RESULTS =
  "Earlier written results belong to earlier work and are not this student's answers or score unless the teacher asked to compare them.";

const ATTACHED_QUESTION =
  "It looks like you're asking to use an attached file, but this is not available at the selected power level. Should we increase the level?";

const partFailure: Record<PartKind, string> = {
  reply: "The reply could not be written.",
  picture: "The picture could not be created.",
  file: "The file could not be created.",
};

async function fileRequest(messages: ChatMessage[], prompt: string, files = conversationFiles(messages)) {
  const earlier = conversationTranscript(messages, files.map((file) => file.filename));
  return { prompt: `${filePrompt(earlier, prompt, files)}\n\n${EARLIER_RESULTS}`, files };
}

function isPdfFile(file: { filename?: string | null; mimeType?: string | null }) {
  return file.mimeType === "application/pdf" || (file.filename ?? "").toLowerCase().endsWith(".pdf");
}

function isPdfPart(part: ChatPart) {
  return isPdfFile(part) || part.text.startsWith("data:application/pdf");
}

function isReadableFile(file: { filename?: string | null; mimeType?: string | null }) {
  return isPdfFile(file) || isOfficeFile(file);
}

function isBundledPart(part: ChatPart) {
  return isPdfPart(part) || isOfficeFile(part);
}

function isStoredFile(part: ChatPart) {
  return part.text.startsWith("data:") && Boolean(part.filename);
}

function download(part: ChatPart) {
  const link = document.createElement("a");
  if (part.text.startsWith("data:")) {
    link.href = part.text;
    link.download = part.filename || "download";
  } else {
    const blob = new Blob([part.text], { type: "text/plain;charset=utf-8" });
    link.href = URL.createObjectURL(blob);
    link.download = part.filename || "reply.txt";
  }
  link.click();
  if (link.href.startsWith("blob:")) URL.revokeObjectURL(link.href);
}

export function ChatThread({
  userId,
  loginSalt,
  vaultSalt,
  connections,
  conversationId,
  initialTitle,
  instructions,
  initialMessages,
  keyOptions,
  selectedKey,
  schoolModelIds,
}: {
  userId: string;
  loginSalt: string;
  vaultSalt: string;
  connections: StoredConnection[];
  conversationId: string;
  initialTitle: string;
  instructions: string;
  initialMessages: ChatMessage[];
  keyOptions: KeyOption[];
  selectedKey: string;
  schoolModelIds: { provider: string; ids: string[] }[];
}) {
  const vault = useVault(userId, loginSalt, vaultSalt);
  const retitle = useChatTitle();
  const power = usePowerLevel(userId, chatToolId);
  const keyId = useLiveKey(selectedKey, keyOptions);
  const selected = keyOptions.find((option) => option.id === keyId) ?? keyOptions[0];
  const schoolRun = selected?.source === "school";
  const connection = connections.find((item) => item.provider === selected?.provider) ?? null;
  const [title, setTitle] = useState(initialTitle);
  const [models, setModels] = useState<string[]>([]);
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<TeacherAttachment[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [thinking, setThinking] = useState(false);
  const [thinkingFrame, setThinkingFrame] = useState(0);
  const threadEnd = useRef<HTMLDivElement>(null);
  const [listening, setListening] = useState(false);
  const [voiceStarting, setVoiceStarting] = useState(false);
  const liveRef = useRef<LiveSession | null>(null);
  const chosenFilesRef = useRef<{ filename: string; mimeType: string; dataUrl: string }[] | null>(null);
  const apiKeyHolder = useRef("");
  const [pending, setPending] = useState<{
    kinds: PartKind[];
    offerIncrease: boolean;
    offerContinue: boolean;
    question?: string;
    resolve: (choice: IncreaseChoice) => void;
  } | null>(null);

  const voiceIds = schoolRun ? (schoolModelIds.find((item) => item.provider === selected?.provider)?.ids ?? []) : models;
  const voiceModel = selected?.provider === "openai" ? chooseModel(voiceIds, power.level, capability.liveVoice) : "";

  useEffect(() => {
    threadEnd.current?.scrollIntoView({ block: "end" });
  }, [messages, thinking]);

  useEffect(() => {
    return () => liveRef.current?.stop();
  }, []);

  useEffect(() => {
    if (voiceModel) return;
    liveRef.current?.stop();
    liveRef.current = null;
    setListening(false);
  }, [voiceModel]);

  useEffect(() => {
    if (!thinking) return;
    const timer = window.setInterval(() => setThinkingFrame((frame) => (frame + 1) % thinkingFrames.length), 400);
    return () => window.clearInterval(timer);
  }, [thinking]);

  useEffect(() => {
    if (!vault.secret || !connection || schoolRun) return;
    let cancelled = false;
    void (async () => {
      try {
        const opened = await openApiKey(connection, vault.secret!);
        const result = await personalModelIds(connection.provider, opened);
        if (cancelled) return;
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setModels(result.ids);
      } catch (caught) {
        if (!cancelled) setError(explain(caught));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [connection, schoolRun, vault.secret]);

  async function storeMessage(authorType: "user" | "assistant", parts: ChatPart[], model?: string | null) {
    const response = await fetch(publicPath(`/api/conversations/${conversationId}/messages`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        authorType,
        model: model ?? null,
        parts: parts.map((part) => ({
          kind: part.kind,
          text: part.text,
          mimeType: part.mimeType,
          filename: part.filename,
        })),
      }),
    });
    const body = (await response.json()) as { id?: string; partIds?: string[]; error?: string };
    if (!response.ok || !body.id) throw new Error(body.error ?? "That message could not be saved.");
    return { id: body.id, partIds: body.partIds ?? [] };
  }

  async function saveMessage(authorType: "user" | "assistant", parts: ChatPart[], model?: string | null) {
    return (await storeMessage(authorType, parts, model)).id;
  }

  async function rememberLabel(messageId: string, partId: string, fileLabel: string) {
    await fetch(publicPath(`/api/conversations/${conversationId}/messages/${messageId}/label`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ partId, fileLabel }),
    });
  }

  async function labelNewFiles(messageId: string, parts: ChatPart[], level: PowerLevel, apiKey: string) {
    const catalog = schoolRun ? await schoolModels() : models;
    const next = [...parts];
    let key = apiKey;
    for (const [index, part] of next.entries()) {
      if (!part.id || !part.filename || !part.text.startsWith("data:") || part.fileLabel || isBundledPart(part)) continue;
      try {
        const excerpt = await readableFileText(part.filename, part.text);
        let label = "";
        if (schoolRun) {
          const response = await fetch(publicPath("/api/org/chat/label"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              provider: "openai",
              level,
              filename: part.filename,
              excerpt,
              mimeType: excerpt ? "" : part.mimeType,
              dataUrl: excerpt ? "" : part.text,
            }),
          });
          const body = (await response.json().catch(() => null)) as { fileLabel?: string; error?: string } | null;
          if (!response.ok) {
            if (body?.error === "Pictures and files need an OpenAI key.") throw new Error(body.error);
            continue;
          }
          label = body?.fileLabel ?? "";
        } else {
          const model = chooseModel(catalog, level, excerpt ? capability.textGeneration : capability.fileGeneration);
          if (model) {
            key = key || (await openApiKey(connection!, vault.secret!));
            label = await labelOpenAiFile({
              apiKey: key,
              model,
              filename: part.filename,
              excerpt,
              mimeType: part.mimeType ?? undefined,
              dataUrl: part.text,
            });
          }
        }
        if (!label) continue;
        await rememberLabel(messageId, part.id, label);
        next[index] = { ...part, fileLabel: label };
      } catch (caught) {
        if (caught instanceof Error && caught.message === "Pictures and files need an OpenAI key.") throw caught;
      }
    }
    return { parts: next, apiKey: key };
  }

  async function chooseFiles(history: ChatMessage[], words: string, level: PowerLevel, apiKey: string) {
    const latest = latestMessageFiles(history);
    const candidates = earlierFileCandidates(history);
    if (latest.length >= 5 || candidates.length === 0) return { files: filesForRead(history, []), apiKey };
    let picked: string[] = [];
    let key = apiKey;
    if (schoolRun) {
      const response = await fetch(publicPath("/api/org/chat/choose"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "openai", level, prompt: words, files: candidates }),
      });
      const body = (await response.json().catch(() => null)) as { ids?: string[]; error?: string } | null;
      if (!response.ok) {
        if (body?.error === "Pictures and files need an OpenAI key.") throw new Error(body.error);
        return { files: filesForRead(history, []), apiKey };
      }
      picked = body?.ids ?? [];
    } else {
      const model = chooseModel(models, level, capability.textGeneration);
      if (model) {
        key = key || (await openApiKey(connection!, vault.secret!));
        const target = callTarget(selected?.provider ?? "openai", key);
        picked = await chooseOpenAiFiles({
          apiKey: target.apiKey,
          baseUrl: target.baseUrl,
          model,
          prompt: words,
          files: candidates,
        });
      }
    }
    return { files: filesForRead(history, picked), apiKey: key };
  }

  function clipTitle(text: string) {
    const clean = text.replace(/\s+/g, " ").trim();
    const cut = clean.length <= 60 ? clean : clean.slice(0, 60);
    const space = cut.lastIndexOf(" ");
    return (space > 24 ? cut.slice(0, space) : cut).trim();
  }

  async function rememberSpoken(authorType: "user" | "assistant", text: string, model?: string) {
    const parts: ChatPart[] = [{ kind: "text", text, mimeType: null, filename: null }];
    const localId = `local-${authorType}-${Date.now()}`;
    setMessages((current) => [
      ...current,
      { id: localId, authorType, model: model ?? null, when: messageWhen(), parts },
    ]);
    try {
      const savedId = await saveMessage(authorType, parts, model);
      setMessages((current) => current.map((item) => (item.id === localId ? { ...item, id: savedId } : item)));
      if (authorType === "user" && (title === "New chat" || title === "New conversation")) {
        await applyTitle(clipTitle(text));
      }
    } catch (caught) {
      setError(explain(caught));
    }
  }

  async function noteVoice(model: string, status: "completed" | "failed") {
    await fetch(publicPath("/api/voice/usage"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "openai", model, status }),
    }).catch(() => undefined);
  }

  async function toggleSpeak() {
    if (liveRef.current) {
      liveRef.current.stop();
      liveRef.current = null;
      setListening(false);
      return;
    }
    if (!voiceModel || !selected) return;
    if (!schoolRun && (!connection || !vault.secret)) return;
    setError("");
    setVoiceStarting(true);
    const spoken = {
      instructions: instructions || "You are a teacher's assistant. Keep spoken replies short.",
      history: spokenHistory(messages),
      onUserText: (text: string) => {
        void rememberSpoken("user", text);
      },
      onAssistantText: (text: string) => {
        void rememberSpoken("assistant", text, voiceModel);
      },
    };
    try {
      const session = schoolRun
        ? await connectSchoolLive({ provider: selected.provider, level: power.level, ...spoken })
        : await connectOpenAiLive({ apiKey: await openApiKey(connection!, vault.secret!), model: voiceModel, ...spoken });
      liveRef.current = session;
      setListening(true);
      if (!schoolRun) void noteVoice(voiceModel, "completed");
    } catch (caught) {
      setError(explain(caught));
      if (!schoolRun) void noteVoice(voiceModel, "failed");
    } finally {
      setVoiceStarting(false);
    }
  }

  async function applyTitle(next: string) {
    if (!next || next === title) return;
    setTitle(next);
    retitle(next);
    await fetch(publicPath(`/api/conversations/${conversationId}`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: next }),
    });
  }

  async function nameChat(apiKey: string, transcript: ChatMessage[], currentTitle: string) {
    const first = transcript.find((message) => message.authorType !== "assistant");
    const firstText = first?.parts.map((part) => (part.text.startsWith("data:") ? "" : part.text)).join(" ") ?? "";
    const placeholder = clipTitle(firstText);
    const provisional =
      currentTitle === "New chat" || currentTitle === "New conversation" || (placeholder.length > 0 && currentTitle === placeholder);
    if (!provisional) return currentTitle;
    let named: string | null = null;
    const spoken = await conversationText(transcript);
    if (schoolRun && selected) {
      try {
        const response = await fetch(publicPath("/api/org/name"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider: selected.provider, transcript: spoken }),
        });
        const body = (await response.json().catch(() => null)) as { name?: string | null } | null;
        named = typeof body?.name === "string" ? body.name : null;
      } catch {
        named = null;
      }
    } else if (apiKey) {
      const low = chooseModel(models, "low", capability.textGeneration);
      if (low) {
        try {
          const target = callTarget(selected?.provider ?? "openai", apiKey);
          const raw = await completeOpenAiStructured({
            apiKey: target.apiKey,
            model: low,
            messages: [
              { role: "system", content: chatNameInstruction },
              { role: "user", content: spoken },
            ],
            schemaName: "chat_name",
            schema: chatNameSchema,
            baseUrl: target.baseUrl,
          });
          named = parseChatName(raw);
        } catch {
          named = null;
        }
      }
    }
    const next = named ?? (currentTitle === "New chat" || currentTitle === "New conversation" ? placeholder : currentTitle);
    if (next && next !== currentTitle) await applyTitle(next);
    return next || currentTitle;
  }

  function ask(kinds: PartKind[], offerIncrease: boolean, offerContinue: boolean, question?: string) {
    return new Promise<IncreaseChoice>((resolve) => {
      setPending({ kinds, offerIncrease, offerContinue, question, resolve });
    });
  }

  function answer(choice: IncreaseChoice) {
    pending?.resolve(choice);
    setPending(null);
  }

  async function route(apiKey: string, prompt: string, turns: ChatTurn[]): Promise<OrchestratorPart[]> {
    const low = chooseModel(models, "low", capability.textGeneration);
    const written = [{ kind: "reply" as const, instruction: prompt }];
    if (!low) return written;
    const messages = [{ role: "system" as const, content: orchestratorInstruction }, ...turns.filter((turn) => turn.role !== "system")];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const raw = await completeOpenAiStructured({
          apiKey,
          model: low,
          messages,
          schemaName: "orchestrator_decision",
          schema: orchestratorJsonSchema,
        });
        const parsed = parseOrchestratorDecision(raw);
        if (!parsed.ok) continue;
        if (!parsed.decision.understood) return written;
        return parsed.decision.parts;
      } catch {
        continue;
      }
    }
    return written;
  }

  async function runPart(apiKey: string, part: OrchestratorPart, model: string, prior: ChatMessage[], baseUrl?: string, requirePictures = false) {
    if (part.kind === "picture") {
      const spoken = [...prior].reverse().find((message) => message.authorType !== "assistant");
      const words = spoken?.parts.filter((item) => !item.text.startsWith("data:")).map((item) => item.text).join("\n").trim() ?? "";
      const image = await generateOpenAiImage({
        apiKey,
        model,
        prompt: [part.instruction, words].filter(Boolean).join("\n\n").slice(0, 12000),
      });
      const parts: ChatPart[] = [{ kind: "image", text: image, mimeType: "image/png", filename: null }];
      const savedId = await saveMessage("assistant", parts, model);
      const created: ChatMessage = { id: savedId, authorType: "assistant", model, when: messageWhen(), parts };
      setThinking(false);
      setMessages((current) => [...current, created]);
      return created;
    }
    if (part.kind === "file") {
      const request = await fileRequest(prior, part.instruction, chosenFilesRef.current ?? undefined);
      const pdfs = request.files.filter(isPdfFile);
      const others = request.files.filter((file) => !isPdfFile(file));
      const bundle = pdfs.length ? await bundlePdfs(prior, pdfs, power.level, true) : "none";
      if (bundle === "declined") return null;
      const createdFile = await generateOpenAiFile({
        apiKey,
        model,
        instructions,
        prompt: [request.prompt, bundle !== "none" ? bundle.text : ""].filter(Boolean).join("\n\n"),
        files: others,
      });
      const parts: ChatPart[] = [
        { kind: "text", text: createdFile.note, mimeType: null, filename: null },
        ...createdFile.files.slice(0, 2).map((file) => ({
          kind: file.mimeType.startsWith("image/") ? "image" : "text",
          text: file.dataUrl,
          mimeType: file.mimeType,
          filename: file.filename,
        })),
      ];
      const savedId = await saveMessage("assistant", parts, model);
      const created: ChatMessage = { id: savedId, authorType: "assistant", model, when: messageWhen(), parts };
      setThinking(false);
      setMessages((current) => [...current, created]);
      return created;
    }
    let reply = "";
    let localId = "";
    const focus = part.instruction.trim();
    const latest = [...prior].reverse().find((message) => message.authorType !== "assistant");
    const latestText = latest?.parts.map((item) => item.text).join("\n").trim() ?? "";
    const writeReply = async (withPictures: boolean) => {
      const turns = await conversationTurns(instructions, prior, withPictures);
      if (focus && focus !== latestText) turns.push({ role: "user", content: `For this reply, focus on: ${focus}` });
      await streamOpenAiChat({
        apiKey,
        model,
        baseUrl,
        messages: turns,
        onDelta: (delta) => {
          reply += delta;
          if (!localId) {
            localId = `local-assistant-${Date.now()}`;
            const id = localId;
            setThinking(false);
            setMessages((current) => [
              ...current,
              { id, authorType: "assistant", model, when: messageWhen(), parts: [{ kind: "text", text: reply, mimeType: null, filename: null }] },
            ]);
            return;
          }
          setMessages((current) =>
            current.map((item) =>
              item.id === localId ? { ...item, parts: [{ kind: "text", text: reply, mimeType: null, filename: null }] } : item,
            ),
          );
        },
      });
    };
    try {
      await writeReply(true);
    } catch (caught) {
      if (requirePictures || reply.trim()) throw caught;
      await writeReply(false);
    }
    if (!reply.trim()) {
      if (localId) setMessages((current) => current.filter((item) => item.id !== localId));
      throw new Error("empty");
    }
    const parts: ChatPart[] = [{ kind: "text", text: reply, mimeType: null, filename: null }];
    const savedId = await saveMessage("assistant", parts, model);
    const created: ChatMessage = { id: savedId, authorType: "assistant", model, when: messageWhen(), parts };
    setMessages((current) => current.map((item) => (item.id === localId ? created : item)));
    return created;
  }

  async function schoolModels() {
    if (models.length > 0) return models;
    const response = await fetch(publicPath("/api/org/models"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "openai" }),
    });
    const body = (await response.json().catch(() => null)) as { ids?: string[]; error?: string } | null;
    if (!response.ok || !body?.ids?.length) throw new Error(body?.error || "The organizational key could not complete that request.");
    setModels(body.ids);
    return body.ids;
  }

  async function runSchoolReply(
    provider: string,
    instruction: string,
    earlier: string,
    level: PowerLevel,
    countStreak: boolean,
    images?: SourcePicture[],
  ) {
    const response = await fetch(publicPath("/api/org/complete"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        toolId: "chat",
        provider,
        level,
        prompt: instruction,
        context: earlier,
        countStreak,
        ...(images && images.length > 0 ? { images } : {}),
      }),
    });
    let reply = "";
    let replyModel: string | null = null;
    let localId = "";
    await readOrgChatStream(response, {
      onModel: (value) => {
        replyModel = value;
      },
      onDelta: (delta) => {
        reply += delta;
        if (!localId) {
          localId = `local-assistant-${Date.now()}`;
          const id = localId;
          setThinking(false);
          setMessages((current) => [
            ...current,
            { id, authorType: "assistant", model: replyModel, when: messageWhen(), parts: [{ kind: "text", text: reply, mimeType: null, filename: null }] },
          ]);
          return;
        }
        setMessages((current) =>
          current.map((item) =>
            item.id === localId ? { ...item, model: replyModel, parts: [{ kind: "text", text: reply, mimeType: null, filename: null }] } : item,
          ),
        );
      },
    });
    if (!reply.trim()) throw new Error("The reply could not be written.");
    const parts: ChatPart[] = [{ kind: "text", text: reply, mimeType: null, filename: null }];
    const savedId = await saveMessage("assistant", parts, replyModel);
    const created: ChatMessage = { id: savedId, authorType: "assistant", model: replyModel, when: messageWhen(), parts };
    setMessages((current) => current.map((item) => (item.id === localId ? created : item)));
    return created;
  }

  async function runSchoolRead(
    instruction: string,
    earlier: string,
    files: { filename: string; mimeType: string; dataUrl: string }[],
    level: PowerLevel,
    countStreak: boolean,
  ) {
    const response = await fetch(publicPath("/api/org/chat/read"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "openai",
        level,
        toolId: "chat",
        prompt: [earlier, instruction].filter(Boolean).join("\n\n"),
        files,
        countStreak,
      }),
    });
    const body = (await response.json().catch(() => null)) as { model?: string; text?: string; error?: string } | null;
    if (!response.ok || !body?.text) throw new Error(body?.error || "The file could not be read.");
    const parts: ChatPart[] = [{ kind: "text", text: body.text, mimeType: null, filename: null }];
    const savedId = await saveMessage("assistant", parts, body.model ?? null);
    const created: ChatMessage = { id: savedId, authorType: "assistant", model: body.model ?? null, when: messageWhen(), parts };
    setThinking(false);
    setMessages((current) => [...current, created]);
    return created;
  }

  async function runSchoolPicture(instruction: string, earlier: string, level: PowerLevel, countStreak: boolean) {
    const response = await fetch(publicPath("/api/org/chat/image"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "openai", level, instruction, context: earlier, countStreak }),
    });
    const body = (await response.json().catch(() => null)) as { model?: string; dataUrl?: string; error?: string } | null;
    if (!response.ok || !body?.dataUrl) throw new Error(body?.error || "The picture could not be made.");
    const parts: ChatPart[] = [{ kind: "image", text: body.dataUrl, mimeType: "image/png", filename: null }];
    const savedId = await saveMessage("assistant", parts, body.model ?? null);
    const created: ChatMessage = { id: savedId, authorType: "assistant", model: body.model ?? null, when: messageWhen(), parts };
    setThinking(false);
    setMessages((current) => [...current, created]);
    return created;
  }

  async function runSchoolEdit(instruction: string, images: SourcePicture[], level: PowerLevel, countStreak: boolean) {
    const response = await fetch(publicPath("/api/org/chat/image"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "openai", level, instruction, images, countStreak }),
    });
    const body = (await response.json().catch(() => null)) as { model?: string; dataUrl?: string; error?: string } | null;
    if (!response.ok || !body?.dataUrl) throw new Error(body?.error || "The picture could not be changed.");
    const parts: ChatPart[] = [{
      kind: "image",
      text: body.dataUrl,
      mimeType: body.dataUrl.startsWith("data:image/jpeg") ? "image/jpeg" : "image/png",
      filename: null,
    }];
    const savedId = await saveMessage("assistant", parts, body.model ?? null);
    const created: ChatMessage = { id: savedId, authorType: "assistant", model: body.model ?? null, when: messageWhen(), parts };
    setThinking(false);
    setMessages((current) => [...current, created]);
    return created;
  }

  async function runSchoolFile(prior: ChatMessage[], instruction: string, level: PowerLevel, countStreak: boolean) {
    const request = await fileRequest(prior, instruction, chosenFilesRef.current ?? undefined);
    const pdfs = request.files.filter(isPdfFile);
    const others = request.files.filter((file) => !isPdfFile(file));
    const bundle = pdfs.length ? await bundlePdfs(prior, pdfs, level, true) : "none";
    if (bundle === "declined") return null;
    const response = await fetch(publicPath("/api/org/chat/file"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "openai",
        level,
        instruction,
        context: [request.prompt, bundle !== "none" ? bundle.text : ""].filter(Boolean).join("\n\n"),
        files: others,
        countStreak,
      }),
    });
    const body = (await response.json().catch(() => null)) as {
      model?: string;
      note?: string;
      files?: { filename: string; mimeType: string; dataUrl: string }[];
      error?: string;
    } | null;
    if (!response.ok || !body?.note || !body.files?.length) throw new Error(body?.error || "The file could not be made.");
    const parts: ChatPart[] = [
      { kind: "text", text: body.note, mimeType: null, filename: null },
      ...body.files.slice(0, 2).map((file) => ({
        kind: file.mimeType.startsWith("image/") ? "image" : "text",
        text: file.dataUrl,
        mimeType: file.mimeType,
        filename: file.filename,
      })),
    ];
    const savedId = await saveMessage("assistant", parts, body.model ?? null);
    const created: ChatMessage = { id: savedId, authorType: "assistant", model: body.model ?? null, when: messageWhen(), parts };
    setThinking(false);
    setMessages((current) => [...current, created]);
    return created;
  }

  async function runSchoolOpenAi(prompt: string, prior: ChatMessage[], started: PowerLevel) {
    const ids = await schoolModels();
    const decision = await fetch(publicPath("/api/org/chat/decide"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "openai", prompt, brief: routingBrief(prior, prompt) }),
    });
    const decidedBody = (await decision.json().catch(() => null)) as { parts?: OrchestratorPart[]; error?: string } | null;
    if (!decision.ok || !decidedBody?.parts?.length) throw new Error(decidedBody?.error || "The chatbot could not reply.");
    const decided = decidedBody.parts;
    let active = started;
    const fits = (level: PowerLevel, part: OrchestratorPart) => Boolean(chooseModel(ids, level, partCapability[part.kind]));
    let runnable = decided.filter((part) => fits(active, part));
    const blocked = decided.filter((part) => !fits(active, part));
    if (blocked.length > 0) {
      const cover = levelCovering(ids, blocked.map((part) => partCapability[part.kind]));
      const offerContinue = runnable.length > 0;
      if (!cover && !offerContinue) throw new Error("That request is not available at any power level.");
      setThinking(false);
      const choice = await ask(blocked.map((part) => part.kind), Boolean(cover), offerContinue);
      if (choice === "no") return prior;
      setThinking(true);
      if (choice === "yes" && cover) {
        power.choose(cover);
        active = cover;
        runnable = decided.filter((part) => fits(active, part));
      }
    }
    const mixed = runnable.length > 1;
    let failed = false;
    let transcript = prior;
    for (const part of runnable) {
      try {
        const teacherFiles = chosenFilesRef.current ?? latestMessageFiles(transcript);
        const earlier = chosenFilesRef.current
          ? [conversationTranscript(transcript, teacherFiles.map((file) => file.filename)), EARLIER_RESULTS].join("\n\n")
          : await conversationText(transcript);
        const readable = teacherFiles.filter(isReadableFile);
        const opaque = teacherFiles.filter((file) => !isReadableFile(file) && !file.mimeType.startsWith("image/"));
        let produced: ChatMessage | null = null;
        if (part.kind === "picture") produced = await runSchoolPicture(part.instruction, "", active, !mixed);
        else if (part.kind === "file") produced = await runSchoolFile(transcript, part.instruction, active, !mixed);
        else if (readable.length > 0 && opaque.length === 0) {
          const bundle = await bundleUploads(transcript, readable, active, false);
          if (bundle === "declined") return transcript;
          if (bundle === "none") throw new PdfReadError("That document could not be read.");
          produced = await replyWithBundle(bundle, part.instruction, transcript, active);
        } else if (teacherFiles.length > 0) {
          const docBundle = readable.length > 0 ? await bundleUploads(transcript, readable, active, true) : "none";
          if (docBundle === "declined") return transcript;
          const attached = opaque.length > 0 ? opaque : teacherFiles.filter((file) => !isReadableFile(file));
          produced = await runSchoolRead(
            part.instruction,
            [conversationTranscript(transcript, attached.map((file) => file.filename)), docBundle !== "none" ? docBundle.text : "", EARLIER_RESULTS].filter(Boolean).join("\n\n"),
            attached,
            active,
            !mixed,
          );
        } else produced = await runSchoolReply("openai", part.instruction, earlier, active, !mixed);
        if (!produced) continue;
        transcript = [...transcript, produced];
      } catch (caught) {
        failed = true;
        setError(explain(caught));
      }
    }
    if (mixed) {
      await fetch(publicPath("/api/org/chat/streak"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "openai", failed }),
      });
    }
    return transcript;
  }

  function assistantHadPicture(history: ChatMessage[]) {
    const previous = [...history].reverse().find((message) => message.authorType === "assistant");
    return Boolean(previous?.parts.some((part) => part.kind === "image" && part.text.startsWith("data:image/")));
  }

  async function consentLevel(ids: string[], level: PowerLevel, ready: boolean, cover: PowerLevel | null, kind: PartKind, question?: string) {
    if (ready) return level;
    if (!cover) {
      setError("That request is not available at any power level.");
      return null;
    }
    setThinking(false);
    const choice = await ask([kind], true, false, question);
    if (choice !== "yes") return null;
    power.choose(cover);
    setThinking(true);
    return cover;
  }

  async function allowFiles(ids: string[], level: PowerLevel) {
    if (chooseModel(ids, level, capability.fileGeneration)) return level;
    const cover = minimumLevel(ids, capability.fileGeneration);
    if (!cover) {
      setError("That request is not available at any power level.");
      return null;
    }
    const choice = await ask(["file"], true, false, ATTACHED_QUESTION);
    if (choice !== "yes") return null;
    power.choose(cover);
    return cover;
  }

  function pdfLabel(text: string) {
    const body = text
      .replace(/^Document:\s*\S+\s*/i, "")
      .replace(/Page \d+/g, "")
      .replace(/This page is attached as a picture\./g, "")
      .replace(/This page is blank\./g, "")
      .replace(/This page could not be read\./g, "")
      .replace(/\s+/g, " ")
      .trim();
    if ((body.match(/[A-Za-z0-9]/g) ?? []).length < 40) return "";
    return body.slice(0, 240);
  }

  async function rememberReading(messageId: string, partId: string, fileReading: string) {
    const response = await fetch(publicPath(`/api/conversations/${conversationId}/messages/${messageId}/reading`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ partId, fileReading }),
    });
    if (!response.ok) return;
    setMessages((current) =>
      current.map((message) =>
        message.id === messageId
          ? { ...message, parts: message.parts.map((part) => (part.id === partId ? { ...part, fileReading } : part)) }
          : message,
      ),
    );
  }

  async function rememberPdfLabel(messageId: string, partId: string, fileLabel: string) {
    if (!fileLabel) return;
    await rememberLabel(messageId, partId, fileLabel);
    setMessages((current) =>
      current.map((message) =>
        message.id === messageId
          ? {
              ...message,
              parts: message.parts.map((part) => (part.id === partId && !part.fileLabel ? { ...part, fileLabel } : part)),
            }
          : message,
      ),
    );
  }

  function locatePdf(history: ChatMessage[], file: { filename: string; dataUrl: string }) {
    for (const message of history) {
      if (message.authorType === "assistant") continue;
      const part = message.parts.find((item) => isPdfPart(item) && item.text === file.dataUrl);
      if (part) return { messageId: message.id, part };
    }
    return null;
  }

  async function readPicturePage(image: string, hint: string, level: PowerLevel, embedded = false) {
    const prompt = [
      embedded ? "This is a picture inside a document a teacher uploaded." : "This is one page of a document a teacher uploaded.",
      "Write a complete reading of the page.",
      "Transcribe every word you can see, in reading order, including headings, questions, numbers, and handwriting.",
      "Keep which question is which, and what was written under it.",
      "After the transcription, describe diagrams, drawings, tables, and layout that the words do not capture.",
      "Do not answer any question on the page. Do not skip a word to be brief.",
      hint ? `Text already stored on the page:\n${hint}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (schoolRun) {
      const response = await fetch(publicPath("/api/org/complete"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "openai",
          level,
          prompt,
          images: [{ mimeType: "image/jpeg", dataUrl: image }],
          countStreak: false,
        }),
      });
      let text = "";
      await readOrgChatStream(response, { onDelta: (delta) => { text += delta; } });
      return text.trim();
    }
    const opened = apiKeyHolder.current || (await openApiKey(connection!, vault.secret!));
    apiKeyHolder.current = opened;
    const target = callTarget(selected?.provider ?? "openai", opened);
    const ids = models;
    const model = chooseModel(ids, level, capability.multimodalInput);
    if (!model) throw new Error("That request is not available at the selected power level.");
    const first = await seeOpenAiPictures({
      apiKey: target.apiKey,
      baseUrl: target.baseUrl,
      model,
      prompt,
      images: [{ dataUrl: image }],
    });
    if (selected?.provider !== "ollama") return first;
    try {
      const checked = await seeOpenAiPictures({
        apiKey: target.apiKey,
        baseUrl: target.baseUrl,
        model,
        promptLimit: 100_000,
        prompt: [
          embedded ? "This is the same picture again." : "This is the same page again.",
          "The first reading is below. It may miss words, handwriting, numbers, or lines, or it may be wrong.",
          "Look at the page and check that every piece of text is in the reading, and that the reading is accurate.",
          "Fill in anything that was missed. Correct anything that is wrong.",
          "Return one complete reading of the page, with those corrections already included.",
          "Keep every word from the first reading that is actually on the page.",
          "Do not return only the changes. Do not leave out a line because it was already read.",
          "Do not answer any question on the page. Do not say what you changed.",
          "",
          "First reading:",
          first,
        ].join("\n"),
        images: [{ dataUrl: image }],
      });
      return checked.trim() || first;
    } catch {
      return first;
    }
  }

  async function bundlePdfs(
    history: ChatMessage[],
    files: { filename: string; mimeType: string; dataUrl: string }[],
    level: PowerLevel,
    forceText: boolean,
  ): Promise<{ text: string; images: { dataUrl: string }[]; level: PowerLevel } | "none" | "declined"> {
    const pdfs = files.filter(isPdfFile);
    if (pdfs.length === 0) return "none";
    const parsed: { messageId: string; part: ChatPart; pages: PdfPageReading[] | null; stored: string | null; filename: string }[] = [];
    for (const file of pdfs) {
      const located = locatePdf(history, file);
      const filename = file.filename || "document.pdf";
      if (located?.part.fileReading?.trim()) {
        parsed.push({ messageId: located.messageId, part: located.part, pages: null, stored: located.part.fileReading, filename });
        continue;
      }
      parsed.push({
        messageId: located?.messageId ?? "",
        part: located?.part ?? { kind: "text", text: file.dataUrl, mimeType: file.mimeType, filename },
        pages: await readPdfPages(file.dataUrl),
        stored: null,
        filename,
      });
    }
    const pictures = parsed.flatMap((item) => item.pages?.filter((page) => page.image) ?? []);
    let active = level;
    if (pictures.length > 0 && (forceText || pictures.length > 3)) {
      const ids = schoolRun ? await schoolModels() : models;
      const ready = Boolean(chooseModel(ids, active, capability.multimodalInput));
      const cover = minimumLevel(ids, capability.multimodalInput);
      const next = await consentLevel(ids, active, ready, cover, "file", ATTACHED_QUESTION);
      if (!next) return "declined";
      active = next;
      for (const item of parsed) {
        if (!item.pages) continue;
        const blocks: { number: number; text: string }[] = [];
        let missed = 0;
        let pictureCount = 0;
        for (const page of item.pages) {
          if (!page.image) {
            blocks.push({ number: page.number, text: page.text });
            continue;
          }
          pictureCount += 1;
          try {
            const reading = await readPicturePage(page.image, page.text, active);
            if (!reading) missed += 1;
            blocks.push({ number: page.number, text: reading || "This page could not be read." });
          } catch (caught) {
            if (caught instanceof PdfReadError) throw caught;
            missed += 1;
            blocks.push({ number: page.number, text: "This page could not be read." });
          }
        }
        const hasText = item.pages.some((page) => !page.image && page.text.trim());
        if (pictureCount > 0 && missed === pictureCount && !hasText) throw new PdfReadError("That PDF could not be read.");
        const text = documentReading(item.filename, blocks).slice(0, 500_000);
        if (item.part.id && item.messageId) {
          item.part.fileReading = text;
          await rememberReading(item.messageId, item.part.id, text);
          if (!item.part.fileLabel) {
            const label = pdfLabel(text);
            if (label) {
              item.part.fileLabel = label;
              await rememberPdfLabel(item.messageId, item.part.id, label);
            }
          }
        }
        item.stored = text;
        item.pages = null;
      }
    }
    const images: { dataUrl: string }[] = [];
    const sections: string[] = [];
    for (const item of parsed) {
      if (item.stored) {
        sections.push(item.stored);
        continue;
      }
      const blocks = (item.pages ?? []).map((page) => {
        if (!page.image) return { number: page.number, text: page.text };
        images.push({ dataUrl: page.image });
        const note = page.text ? `${page.text}\nThis page is attached as a picture.` : "This page is attached as a picture.";
        return { number: page.number, text: note };
      });
      const reading = documentReading(item.filename, blocks);
      if (item.part.id && item.messageId && !item.part.fileLabel) {
        const label = pdfLabel(reading);
        if (label) {
          item.part.fileLabel = label;
          await rememberPdfLabel(item.messageId, item.part.id, label);
        }
      }
      sections.push(reading);
    }
    const text = sections.join("\n\n");
    return { text: text.length > 90_000 ? `${text.slice(0, 90_000)}\n\nThe rest of the document was left out.` : text, images, level: active };
  }

  async function officeReadingFor(history: ChatMessage[], file: { filename: string; dataUrl: string }, level: PowerLevel) {
    const part = history
      .filter((message) => message.authorType !== "assistant")
      .flatMap((message) => message.parts.map((item) => ({ messageId: message.id, item })))
      .find((entry) => isOfficeFile(entry.item) && entry.item.text === file.dataUrl);
    if (part?.item.fileReading?.trim()) return { text: part.item.fileReading, level };
    const pieces = await readOfficePieces(file.dataUrl, file.filename || "document");
    const pictures = pieces.filter((piece) => piece.kind === "image");
    let active = level;
    let canSee = false;
    if (pictures.length > 0) {
      const ids = schoolRun ? await schoolModels() : models;
      const ready = Boolean(chooseModel(ids, active, capability.multimodalInput));
      const cover = minimumLevel(ids, capability.multimodalInput);
      if (ready || cover) {
        const next = await consentLevel(ids, active, ready, cover, "file", ATTACHED_QUESTION);
        if (!next) return "declined" as const;
        active = next;
        canSee = true;
      }
    }
    const seen = new Map<string, string>();
    let missed = 0;
    const lines: string[] = [];
    for (const piece of pieces) {
      if (piece.kind === "text") {
        lines.push(piece.text);
        continue;
      }
      let reading = seen.get(piece.dataUrl);
      if (reading === undefined) {
        if (!canSee) reading = "This picture could not be read.";
        else {
          try {
            reading = (await readPicturePage(piece.dataUrl, "", active, true)).trim() || "This picture could not be read.";
          } catch (caught) {
            if (caught instanceof PdfReadError || caught instanceof OfficeReadError) throw caught;
            reading = "This picture could not be read.";
          }
        }
        if (reading === "This picture could not be read.") missed += 1;
        seen.set(piece.dataUrl, reading);
      }
      lines.push(`Picture:\n${reading}`);
    }
    const words = pieces.some((piece) => piece.kind === "text" && piece.text.trim() && piece.text !== "This picture could not be read." && !/^Slide \d+$/.test(piece.text.trim()) && !piece.text.endsWith("\nThis sheet is empty."));
    if (pictures.length > 0 && missed === seen.size && !words) throw new OfficeReadError("That document could not be read.");
    const reading = `Document: ${file.filename || "document"}\n\n${lines.join("\n\n")}`.slice(0, 500_000);
    if (part?.item.id && part.messageId) {
      part.item.fileReading = reading;
      await rememberReading(part.messageId, part.item.id, reading);
      if (!part.item.fileLabel) {
        const label = pdfLabel(reading);
        if (label) {
          part.item.fileLabel = label;
          await rememberPdfLabel(part.messageId, part.item.id, label);
        }
      }
    }
    return { text: reading, level: active };
  }

  async function bundleUploads(
    history: ChatMessage[],
    files: { filename: string; mimeType: string; dataUrl: string }[],
    level: PowerLevel,
    forceText: boolean,
  ) {
    const pdfs = files.filter(isPdfFile);
    const office = files.filter(isOfficeFile);
    if (pdfs.length === 0 && office.length === 0) return "none" as const;
    const pdfBundle = pdfs.length > 0 ? await bundlePdfs(history, pdfs, level, forceText) : "none";
    if (pdfBundle === "declined") return "declined" as const;
    let active = pdfBundle === "none" ? level : pdfBundle.level;
    const sections = pdfBundle !== "none" ? [pdfBundle.text] : [];
    for (const file of office) {
      const reading = await officeReadingFor(history, file, active);
      if (reading === "declined") return "declined" as const;
      active = reading.level;
      sections.push(reading.text);
    }
    const text = sections.filter(Boolean).join("\n\n");
    return {
      text: text.length > 90_000 ? `${text.slice(0, 90_000)}\n\nThe rest of the document was left out.` : text,
      images: pdfBundle === "none" ? [] : pdfBundle.images,
      level: active,
    };
  }

  async function replyWithBundle(
    bundle: { text: string; images: { dataUrl: string }[]; level: PowerLevel },
    question: string,
    prior: ChatMessage[],
    level: PowerLevel,
  ) {
    const askedBody = `${bundle.text}\n\nThe teacher asked:\n${question}`;
    const asked = askedBody.length > 100_000 ? askedBody.slice(-100_000) : askedBody;
    if (schoolRun) {
      const earlier = await conversationText(
        prior.map((message, index) => {
          if (index !== prior.length - 1 || message.authorType === "assistant") return message;
          return { ...message, parts: message.parts.filter((part) => !isBundledPart(part)) };
        }),
      );
      const latest = [...prior].reverse().find((message) => message.authorType !== "assistant");
      const seen = new Set(bundle.images.map((image) => image.dataUrl));
      const images: SourcePicture[] = bundle.images.map((image) => ({ mimeType: "image/jpeg", dataUrl: image.dataUrl }));
      for (const part of latest?.parts ?? []) {
        if (images.length >= 5 || seen.has(part.text) || part.text.length > 8_000_000) continue;
        if (part.text.startsWith("data:image/png")) images.push({ mimeType: "image/png", dataUrl: part.text });
        else if (part.text.startsWith("data:image/jpeg")) images.push({ mimeType: "image/jpeg", dataUrl: part.text });
      }
      return runSchoolReply("openai", asked, earlier, bundle.level || level, true, images.length > 0 ? images : undefined);
    }
    const opened = apiKeyHolder.current || (await openApiKey(connection!, vault.secret!));
    apiKeyHolder.current = opened;
    const target = callTarget(selected?.provider ?? "openai", opened);
    const model = chooseModel(models, bundle.level, bundle.images.length > 0 ? capability.multimodalInput : capability.textGeneration);
    if (!model) throw new Error("That request is not available at the selected power level.");
    const synthetic = prior.map((message, index) => {
      if (index !== prior.length - 1 || message.authorType === "assistant") return message;
      return {
        ...message,
        parts: [
          ...message.parts.filter((part) => !isBundledPart(part)),
          { kind: "text", text: bundle.text, mimeType: null, filename: null },
          ...bundle.images.map((image) => ({ kind: "image", text: image.dataUrl, mimeType: "image/jpeg", filename: null })),
        ],
      };
    });
    return runPart(target.apiKey, { kind: "reply", instruction: question }, model, synthetic, target.baseUrl, bundle.images.length > 0);
  }

  async function runRead(apiKey: string, model: string, prior: ChatMessage[], focus: string, level: PowerLevel) {
    const files = chosenFilesRef.current ?? latestMessageFiles(prior);
    const readable = files.filter(isReadableFile);
    const opaque = files.filter((file) => !isReadableFile(file) && !file.mimeType.startsWith("image/"));
    const bundle = readable.length ? await bundleUploads(prior, readable, level, opaque.length > 0) : "none";
    if (bundle === "declined") return null;
    if (opaque.length === 0 && bundle !== "none") return replyWithBundle(bundle, focus, prior, level);
    const attached = opaque.length > 0 ? opaque : files.filter((file) => !isReadableFile(file));
    apiKeyHolder.current = apiKey;
    const text = await readOpenAiFiles({
      apiKey,
      model,
      prompt: [conversationTranscript(prior, attached.map((file) => file.filename)), bundle !== "none" ? bundle.text : "", focus, EARLIER_RESULTS].filter(Boolean).join("\n\n"),
      files: attached,
    });
    const parts: ChatPart[] = [{ kind: "text", text, mimeType: null, filename: null }];
    const savedId = await saveMessage("assistant", parts, model);
    const created: ChatMessage = { id: savedId, authorType: "assistant", model, when: messageWhen(), parts };
    setThinking(false);
    setMessages((current) => [...current, created]);
    return created;
  }

  async function send() {
    const prompt = draft.trim();
    if ((!prompt && attachments.length === 0) || busy || pending || !selected) return;
    if (!schoolRun && (!connection || !vault.secret)) return;
    const preview = [
      ...messages,
      {
        authorType: "user",
        parts: [
          ...(prompt ? [{ kind: "text", text: prompt }] : []),
          ...attachments.map((file) => ({ kind: file.partKind, text: file.dataUrl })),
        ],
      },
    ];
    const plannedSources = sourcePictures(preview, prompt);
    const planned = classifyPictureRequest(prompt, assistantHadPicture(messages), plannedSources.length > 0);
    const hasUnreadableDocuments =
      attachments.some((file) => !file.mimeType.startsWith("image/") && !isReadableFile(file)) ||
      latestTeacherFiles(messages).some((file) => !file.mimeType.startsWith("image/") && !isReadableFile(file));
    const hasReadable = attachments.some(isReadableFile) || latestTeacherFiles(messages).some(isReadableFile);
    const onlyImages =
      (attachments.length > 0 || latestTeacherFiles(messages).length > 0) &&
      attachments.every((file) => file.mimeType.startsWith("image/")) &&
      latestTeacherFiles(messages).every((file) => file.mimeType.startsWith("image/"));
    const hasDocuments = hasUnreadableDocuments;
    const reading =
      (hasUnreadableDocuments && (planned === "look" || planned === null)) ||
      (selected.provider === "openai" && planned === null && onlyImages);
    const ollamaSeesPictures =
      selected.provider === "ollama" &&
      !hasDocuments &&
      planned !== "edit" &&
      planned !== "create" &&
      (planned === "look" ||
        plannedSources.length > 0 ||
        attachments.some((file) => file.mimeType.startsWith("image/")) ||
        latestTeacherFiles(messages).some((file) => file.mimeType.startsWith("image/")));
    if ((reading || (planned && planned !== "missing")) && selected.provider !== "openai" && !ollamaSeesPictures) {
      setError("Pictures and files need an OpenAI key.");
      return;
    }
    let started = power.level;
    if (reading && !ollamaSeesPictures) {
      try {
        const ids = schoolRun ? await schoolModels() : models;
        const next = await allowFiles(ids, started);
        if (!next) return;
        started = next;
      } catch (caught) {
        setError(explain(caught));
        return;
      }
    }
    setBusy("thinking");
    setThinking(true);
    setError("");
    const asked = prompt || "The teacher attached files and did not add other words. Reply using those files.";
    const userMessage: ChatMessage = {
      id: `local-user-${Date.now()}`,
      authorType: "user",
      when: messageWhen(),
      parts: [
        ...(prompt ? [{ kind: "text", text: prompt, mimeType: null, filename: null }] : []),
        ...attachments.map((file) => ({
          kind: file.partKind,
          text: file.dataUrl,
          mimeType: file.mimeType,
          filename: file.filename,
        })),
      ],
    };
    let nextMessages = [...messages, userMessage];
    let context = nextMessages;
    let apiKey = "";
    setMessages(nextMessages);
    try {
      chosenFilesRef.current = null;
      const storedUser = await storeMessage("user", userMessage.parts);
      const userParts = userMessage.parts.map((part, index) => ({ ...part, id: storedUser.partIds[index] }));
      const userIdSaved = storedUser.id;
      nextMessages = [...messages, { ...userMessage, id: userIdSaved, parts: userParts }];
      context = nextMessages;
      setDraft("");
      setAttachments([]);
      setMessages((current) => current.map((item) => (item.id === userMessage.id ? { ...item, id: userIdSaved, parts: userParts } : item)));
      const sources = sourcePictures(nextMessages, prompt);
      const request = classifyPictureRequest(prompt, assistantHadPicture(messages), sources.length > 0);
      const documents = latestTeacherFiles(nextMessages).some((file) => !file.mimeType.startsWith("image/"));
      if (request === "missing") {
        setError("There is no picture to use.");
        return;
      }
      if (selected.provider === "ollama" && !documents && sources.length > 0 && request !== "edit" && request !== "create") {
        const model = chooseModel(models, started, capability.multimodalInput);
        if (!model) {
          setError("That request is not available at the selected power level.");
          return;
        }
        const lookWords = prompt || "The teacher attached a picture and did not add other words. Reply using the picture.";
        try {
          apiKey = await openApiKey(connection!, vault.secret!);
          const target = callTarget("ollama", apiKey);
          const earlier = (await conversationText(messages)).slice(-6000);
          const combined = [earlier, lookWords].filter(Boolean).join("\n\n");
          const text = await seeOpenAiPictures({
            apiKey: target.apiKey,
            baseUrl: target.baseUrl,
            model,
            prompt: combined.length > 12000 ? combined.slice(-12000) : combined,
            images: sources,
          });
          const parts: ChatPart[] = [{ kind: "text", text, mimeType: null, filename: null }];
          const savedId = await saveMessage("assistant", parts, model);
          const created: ChatMessage = { id: savedId, authorType: "assistant", model, when: messageWhen(), parts };
          setThinking(false);
          setMessages((current) => [...current, created]);
          context = [...context, created];
        } catch (caught) {
          setError(explain(caught));
        }
        return;
      }
      if (request === "edit" || request === "create" || (request === "look" && !documents && sources.length > 0)) {
        if (selected.provider !== "openai") throw new Error("Pictures and files need an OpenAI key.");
        const ids = schoolRun ? await schoolModels() : models;
        let active = started;
        const alsoLook = request === "edit" && /\b(what|who|which|describe|how many)\b/i.test(prompt);
        let failed = false;
        if (request === "look" || alsoLook) {
          const ready = Boolean(chooseModel(ids, active, capability.multimodalInput));
          const cover = minimumLevel(ids, capability.multimodalInput);
          const next = await consentLevel(ids, active, ready, cover, "file", ATTACHED_QUESTION);
          if (!next) return;
          active = next;
          const lookWords = prompt || "The teacher attached a picture and did not add other words.";
          try {
            if (!schoolRun) apiKey = await openApiKey(connection!, vault.secret!);
            const produced = schoolRun
              ? await runSchoolReply("openai", lookWords, "", active, !alsoLook, sources)
              : await (async () => {
                  const model = chooseModel(ids, active, capability.multimodalInput);
                  if (!model) throw new Error("That request is not available at the selected power level.");
                  const text = await seeOpenAiPictures({ apiKey, model, prompt: lookWords, images: sources });
                  const parts: ChatPart[] = [{ kind: "text", text, mimeType: null, filename: null }];
                  const savedId = await saveMessage("assistant", parts, model);
                  const created: ChatMessage = { id: savedId, authorType: "assistant", model, when: messageWhen(), parts };
                  setThinking(false);
                  setMessages((current) => [...current, created]);
                  return created;
                })();
            if (produced) context = [...context, produced];
          } catch (caught) {
            failed = true;
            setError(explain(caught));
            if (request === "look") return;
          }
        }
        if (request === "look") return;
        if (request === "edit") {
          const ready = Boolean(preferEditModel(ids, active));
          const cover = minimumLevel(
            ids.filter((id) => id.toLowerCase().includes("gpt-image")),
            capability.imageGeneration,
          );
          const next = await consentLevel(ids, active, ready, cover, "picture");
          if (!next) return;
          active = next;
          const model = preferEditModel(ids, active);
          if (!model) throw new Error("That request is not available at the selected power level.");
          try {
            const produced = schoolRun
              ? await runSchoolEdit(prompt || "Recreate this picture.", sources, active, !alsoLook)
              : await (async () => {
                  apiKey = apiKey || (await openApiKey(connection!, vault.secret!));
                  const image = await editOpenAiImage({
                    apiKey,
                    model,
                    prompt: prompt || "Recreate this picture.",
                    images: sources,
                  });
                  const parts: ChatPart[] = [{ kind: "image", text: image, mimeType: "image/png", filename: null }];
                  const savedId = await saveMessage("assistant", parts, model);
                  const created: ChatMessage = { id: savedId, authorType: "assistant", model, when: messageWhen(), parts };
                  setThinking(false);
                  setMessages((current) => [...current, created]);
                  return created;
                })();
            if (produced) context = [...context, produced];
          } catch (caught) {
            failed = true;
            setError(explain(caught));
          }
          if (schoolRun && alsoLook) {
            await fetch(publicPath("/api/org/chat/streak"), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ provider: "openai", failed }),
            });
          }
          return;
        }
        const ready = Boolean(chooseModel(ids, active, capability.imageGeneration));
        const cover = minimumLevel(ids, capability.imageGeneration);
        const next = await consentLevel(ids, active, ready, cover, "picture");
        if (!next) return;
        active = next;
        const model = chooseModel(ids, active, capability.imageGeneration);
        if (!model) throw new Error("That request is not available at the selected power level.");
        try {
          const produced = schoolRun
            ? await runSchoolPicture(prompt, "", active, true)
            : await (async () => {
                apiKey = await openApiKey(connection!, vault.secret!);
                let image = "";
                try {
                  image = await generateOpenAiImage({ apiKey, model, prompt });
                } catch {
                  throw new Error("The picture could not be made.");
                }
                const parts: ChatPart[] = [{ kind: "image", text: image, mimeType: "image/png", filename: null }];
                const savedId = await saveMessage("assistant", parts, model);
                const created: ChatMessage = { id: savedId, authorType: "assistant", model, when: messageWhen(), parts };
                setThinking(false);
                setMessages((current) => [...current, created]);
                return created;
              })();
          if (produced) context = [...context, produced];
        } catch (caught) {
          setError(explain(caught));
        }
        return;
      }
      if (selected.provider === "openai") {
        const labeled = await labelNewFiles(userIdSaved, userParts, started, apiKey);
        apiKey = labeled.apiKey;
        nextMessages = [...messages, { ...userMessage, id: userIdSaved, parts: labeled.parts }];
        context = nextMessages;
        const chosen = await chooseFiles(nextMessages, asked, started, apiKey);
        apiKey = chosen.apiKey;
        chosenFilesRef.current = chosen.files;
        setMessages((current) => current.map((item) => (item.id === userIdSaved ? { ...item, parts: labeled.parts } : item)));
      }
      if (selected.provider !== "openai" && asksForPictureOrFile(prompt)) {
        const making =
          /\b(draw|sketch|illustrate)\b/i.test(prompt) ||
          /\b(make|create|generate|export)\b(?:\s+\w+){0,6}\s+(?:a\s+|an\s+|the\s+)?(?:docx|xlsx|pptx|spreadsheet|powerpoint|word document|slide deck)\b/i.test(prompt);
        if (!hasReadable || making) throw new Error("Pictures and files need an OpenAI key.");
      }
      if (schoolRun && selected.provider === "openai") {
        context = await runSchoolOpenAi(asked, nextMessages, started);
        return;
      }
      if (schoolRun) {
        const produced = await runSchoolReply(selected.provider, asked, await conversationText(messages), started, true);
        if (produced) context = [...context, produced];
        return;
      }
      apiKey = await openApiKey(connection!, vault.secret!);
      apiKeyHolder.current = apiKey;
      if (selected.provider !== "openai") {
        if (hasReadable || latestTeacherFiles(nextMessages).some(isReadableFile)) {
          const chosen = await chooseFiles(nextMessages, asked, started, apiKey);
          apiKey = chosen.apiKey;
          apiKeyHolder.current = apiKey;
          chosenFilesRef.current = chosen.files;
          const readable = chosen.files.filter(isReadableFile);
          const opaque = chosen.files.filter((file) => !isReadableFile(file) && !file.mimeType.startsWith("image/"));
          if (opaque.length > 0) throw new Error("Pictures and files need an OpenAI key.");
          if (readable.length > 0) {
            const bundle = await bundleUploads(nextMessages, readable, started, false);
            if (bundle === "declined") return;
            if (bundle === "none") throw new OfficeReadError("That document could not be read.");
            const produced = await replyWithBundle(bundle, asked, nextMessages, bundle.level);
            if (produced) context = [...context, produced];
            return;
          }
        }
        const model = chooseModel(models, started, capability.textGeneration);
        if (!model) throw new Error("That request is not available at the selected power level.");
        const target = callTarget(selected.provider, apiKey);
        const produced = await runPart(target.apiKey, { kind: "reply", instruction: asked }, model, nextMessages, target.baseUrl);
        if (produced) context = [...context, produced];
        return;
      }
      const decided = await route(apiKey, asked, [{ role: "user", content: routingBrief(nextMessages, asked) }]);
      let active: PowerLevel = started;
      let runnable = decided.flatMap((part) => {
        const model = chooseModel(models, active, partCapability[part.kind]);
        return model ? [{ part, model }] : [];
      });
      const blocked = decided.filter((part) => !chooseModel(models, active, partCapability[part.kind]));
      if (blocked.length > 0) {
        const cover = levelCovering(
          models,
          blocked.map((part) => partCapability[part.kind]),
        );
        const offerContinue = runnable.length > 0;
        if (!cover && !offerContinue) {
          setError("That request is not available at any power level.");
          return;
        }
        setThinking(false);
        const choice = await ask(
          blocked.map((part) => part.kind),
          Boolean(cover),
          offerContinue,
        );
        if (choice === "no") return;
        setThinking(true);
        if (choice === "yes" && cover) {
          power.choose(cover);
          active = cover;
          runnable = decided.flatMap((part) => {
            const model = chooseModel(models, active, partCapability[part.kind]);
            return model ? [{ part, model }] : [];
          });
        }
      }
      for (const item of runnable) {
        setBusy("thinking");
        try {
          const teacherFiles = chosenFilesRef.current ?? latestMessageFiles(context);
          const needsContainer = teacherFiles.some((file) => !isReadableFile(file) && !file.mimeType.startsWith("image/"));
          const fileModel = item.part.kind === "reply" && needsContainer ? chooseModel(models, active, capability.fileGeneration) : "";
          if (item.part.kind === "reply" && needsContainer && !fileModel) {
            throw new Error("That request is not available at the selected power level.");
          }
          const produced =
            item.part.kind === "reply" && teacherFiles.length
              ? await runRead(apiKey, fileModel, context, item.part.instruction, active)
              : await runPart(apiKey, item.part, item.model, context);
          if (produced) context = [...context, produced];
        } catch (caught) {
          if (caught instanceof VaultPasswordError) {
            setError(OLD_KEY_MESSAGE);
            break;
          }
          if (caught instanceof PdfReadError || caught instanceof OfficeReadError) {
            setError(caught.message);
            break;
          }
          setError(partFailure[item.part.kind]);
        }
      }
    } catch (caught) {
      setError(explain(caught));
    } finally {
      setThinking(false);
      try {
        await nameChat(apiKey, context, title);
      } catch {
        // A finished reply stays even when the chat cannot be named yet.
      }
      setBusy("");
    }
  }

  return (
    <>
      <div className="wa-head">
        <Link className="wa-back" href="/chat">
          Chats
        </Link>
        <div className="wa-power">
          <span>Power Level:</span>
          <PowerLevelPicker value={power.level} onChange={power.choose} disabled={Boolean(busy) || Boolean(pending)} />
        </div>
        <Link className="wa-home" href="/dashboard" aria-label="My Tools">
          <HomeIcon />
        </Link>
      </div>
      <div className="wa-messages">
        {messages.length === 0 ? <p className="wa-start">Write a prompt below to start a conversation!</p> : null}
        {messages.map((message) => {
          const outgoing = message.authorType === "user";
          const hasText = message.parts.some(
            (part) => !isStoredFile(part) && !(part.kind === "image" && part.text.startsWith("data:image/")) && part.text.trim(),
          );
          return (
            <div className={outgoing ? "wa-bubble-row out" : "wa-bubble-row"} key={message.id}>
              <div className="wa-bubble">
                {message.authorType === "assistant" ? <ModelInfo model={message.model} /> : null}
                {message.parts.map((part, index) =>
                  part.kind === "image" && part.text.startsWith("data:image/") ? (
                    <div key={index}>
                      <img alt={part.filename ?? "Picture"} src={part.text} />
                      {part.filename ? (
                        <button className="quiet" type="button" onClick={() => download(part)}>
                          Download {part.filename}
                        </button>
                      ) : null}
                    </div>
                  ) : isStoredFile(part) ? (
                    <div key={index}>
                      <button className="quiet" type="button" onClick={() => download(part)}>
                        Download {part.filename}
                      </button>
                    </div>
                  ) : message.authorType === "assistant" ? (
                    <Markdown key={index}>{part.text}</Markdown>
                  ) : (
                    <div className="bubble-text" key={index}>
                      {part.text}
                    </div>
                  ),
                )}
                {hasText || message.when ? (
                  <div className="wa-meta">
                    {hasText ? <CopyText /> : null}
                    {message.when ? <span className="wa-time">{message.when}</span> : null}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
        {thinking ? (
          <div className="wa-bubble-row">
            <div className="wa-bubble" aria-label="thinking">
              <span aria-hidden="true">{thinkingFrames[thinkingFrame]}</span>
            </div>
          </div>
        ) : null}
        <div ref={threadEnd} />
      </div>
      {error ? <p className="wa-status">{error}</p> : null}
      {!connection && !schoolRun ? (
        <p className="wa-gate notice">
          Add a key before this chat can reply. <Link href="/settings?section=keys">Set up a key</Link>
        </p>
      ) : null}
      {connection && vault.ready && !vault.secret && !schoolRun ? (
        <form className="wa-gate" onSubmit={vault.unlock}>
          <p>Enter the password you use to sign in. This browser uses it to open your keys and does not send it to Teatime.</p>
          <label>
            Password
            <input
              type="password"
              value={vault.password}
              onChange={(event) => vault.setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          {vault.error ? <p className="error">{vault.error}</p> : null}
          <button type="submit" disabled={vault.busy}>
            {vault.busy ? "Checking password…" : "Unlock"}
          </button>
        </form>
      ) : null}
      {schoolRun || (connection && vault.secret) ? (
        <form
          className="wa-reply"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <ChatAttach files={attachments} onChange={setAttachments} disabled={Boolean(busy) || Boolean(pending)}>
          <textarea
            aria-label="Message"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            rows={1}
            required={attachments.length === 0}
          />
          {voiceModel ? (
            <button
              className="wa-mic"
              type="button"
              aria-label={listening ? "Stop" : voiceStarting ? "Starting" : "Speak"}
              aria-pressed={listening}
              disabled={voiceStarting || Boolean(busy)}
              onClick={() => void toggleSpeak()}
            >
              <MicIcon />
            </button>
          ) : null}
          <button className="wa-send" type="submit" aria-label={busy || "Send"} disabled={Boolean(busy) || Boolean(pending) || (!schoolRun && models.length === 0)}>
            <SendIcon />
          </button>
          </ChatAttach>
        </form>
      ) : null}
      {pending ? (
        <PowerIncreaseDialog
          kinds={pending.kinds}
          offerContinue={pending.offerContinue}
          offerIncrease={pending.offerIncrease}
          question={pending.question}
          onChoose={answer}
        />
      ) : null}
    </>
  );
}

const thinkingFrames = ["thinking.", "thinking..", "thinking...", "thinking.."];

function shownParts(button: HTMLButtonElement) {
  const bubble = button.closest(".wa-bubble");
  if (!bubble) return [];
  return [...bubble.querySelectorAll<HTMLElement>(".markdown, .bubble-text")].filter((node) => node.innerText.trim());
}

function styledClone(source: HTMLElement) {
  const clone = source.cloneNode(true) as HTMLElement;
  const sources = [source, ...source.querySelectorAll<HTMLElement>("*")];
  const clones = [clone, ...clone.querySelectorAll<HTMLElement>("*")];
  sources.forEach((from, index) => {
    const to = clones[index];
    if (!to || to.tagName === "SVG" || to.closest("svg")) return;
    to.removeAttribute("data-cursor-ref");
    const computed = getComputedStyle(from);
    const tag = from.tagName;
    const semanticBold = tag === "STRONG" || tag === "B" || /^H[1-6]$/.test(tag);
    const weight = Number(computed.fontWeight);
    const style = [
      semanticBold || weight >= 600 ? "font-weight: bold" : "",
      computed.fontStyle === "italic" || tag === "EM" || tag === "I" ? "font-style: italic" : "",
      `font-size: ${computed.fontSize}`,
      `font-family: ${computed.fontFamily}`,
      computed.textDecorationLine && computed.textDecorationLine !== "none" ? `text-decoration: ${computed.textDecorationLine}` : "",
      computed.color ? `color: ${computed.color}` : "",
    ];
    const background = computed.backgroundColor;
    if ((tag === "CODE" || tag === "PRE") && background && background !== "transparent" && background !== "rgba(0, 0, 0, 0)") {
      style.push(`background-color: ${background}`);
    }
    to.setAttribute("style", style.filter(Boolean).join("; "));
  });
  return clone;
}

async function copyDisplayed(button: HTMLButtonElement) {
  const nodes = shownParts(button);
  if (!nodes.length) return false;
  const holder = document.createElement("div");
  for (const node of nodes) holder.appendChild(styledClone(node));
  const plain = nodes.map((node) => node.innerText.trim()).filter(Boolean).join("\n\n");
  const html = `<html><body><!--StartFragment-->${holder.innerHTML}<!--EndFragment--></body></html>`;
  const onCopy = (event: ClipboardEvent) => {
    event.preventDefault();
    event.clipboardData?.setData("text/html", html);
    event.clipboardData?.setData("text/plain", plain);
  };
  document.addEventListener("copy", onCopy, true);
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  document.removeEventListener("copy", onCopy, true);
  if (copied) return true;
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plain], { type: "text/plain" }),
      }),
    ]);
    return true;
  } catch {
    return false;
  }
}

function CopyText() {
  const [copied, setCopied] = useState(false);

  return (
    <button
      className="copy-text"
      type="button"
      aria-label={copied ? "Copied" : "Copy"}
      onClick={(event) => {
        void copyDisplayed(event.currentTarget).then((ok) => {
          if (!ok) return;
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </button>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 7V4h11v12h-3v3H5V7h3zm2 0h6v8h2V6H10v1zM7 9v9h8v-2H9V9H7z"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
      <path fill="currentColor" d="M9.2 16.2 5 12l1.4-1.4 2.8 2.8 7.4-7.4L18 7.4z" />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path fill="currentColor" d="M12 3.2 3 11h2v8h5v-5h4v5h5v-8h2L12 3.2z" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"
      />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path fill="currentColor" d="M3 11.5 21 3l-7.2 18-2.3-7.2L3 11.5zm8.2 1.7 1.4 4.3 4.2-10.4-5.6 6.1z" />
    </svg>
  );
}
