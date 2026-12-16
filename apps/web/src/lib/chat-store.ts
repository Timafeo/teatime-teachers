import {
  agents,
  conversationParticipants,
  conversations,
  getDb,
  messageParts,
  messages,
} from "@teatime/db";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import type { IncomingPart } from "./chat-input";

export function formatChatWhen(value: Date) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(value);
}

export async function listChatbots(userId: string) {
  const db = getDb();
  const bots = await db
    .select()
    .from(agents)
    .where(eq(agents.ownerUserId, userId))
    .orderBy(desc(agents.createdAt));
  const threads = await db
    .select()
    .from(conversations)
    .where(eq(conversations.ownerUserId, userId))
    .orderBy(desc(conversations.createdAt));
  const links =
    threads.length === 0
      ? []
      : await db
          .select()
          .from(conversationParticipants)
          .where(
            and(
              eq(conversationParticipants.participantType, "agent"),
              inArray(
                conversationParticipants.conversationId,
                threads.map((thread) => thread.id),
              ),
            ),
          );
  return bots.map((bot) => ({
    agentId: bot.id,
    name: bot.name,
    instructions: bot.systemPrompt,
    model: bot.model,
    conversations: threads
      .filter((thread) =>
        links.some((link) => link.conversationId === thread.id && link.participantId === bot.id),
      )
      .map((thread) => ({
        id: thread.id,
        title: thread.title,
        when: formatChatWhen(thread.createdAt),
      })),
  }));
}

async function conversationsWithMessages(ids: string[]) {
  if (ids.length === 0) return new Set<string>();
  const rows = await getDb()
    .selectDistinct({ conversationId: messages.conversationId })
    .from(messages)
    .where(inArray(messages.conversationId, ids));
  return new Set(rows.map((row) => row.conversationId));
}

export async function recentConversations(userId: string, limit: number) {
  const threads = await getDb()
    .select()
    .from(conversations)
    .where(eq(conversations.ownerUserId, userId))
    .orderBy(desc(conversations.createdAt));
  const started = await conversationsWithMessages(threads.map((thread) => thread.id));
  const kept = threads.filter((thread) => started.has(thread.id)).slice(0, limit);
  if (kept.length === 0) return [];
  const links = await getDb()
    .select()
    .from(conversationParticipants)
    .where(
      and(
        eq(conversationParticipants.participantType, "agent"),
        inArray(
          conversationParticipants.conversationId,
          kept.map((thread) => thread.id),
        ),
      ),
    );
  const bots = await getDb()
    .select({ id: agents.id, name: agents.name })
    .from(agents)
    .where(eq(agents.ownerUserId, userId));
  return kept.map((thread) => {
    const link = links.find((item) => item.conversationId === thread.id);
    const bot = bots.find((item) => item.id === link?.participantId);
    return {
      id: thread.id,
      title: thread.title,
      name: bot?.name ?? "Chat",
      when: formatChatWhen(thread.createdAt),
    };
  });
}

export async function ownedAgent(userId: string, agentId: string) {
  const [agent] = await getDb()
    .select()
    .from(agents)
    .where(and(eq(agents.id, agentId), eq(agents.ownerUserId, userId)))
    .limit(1);
  return agent ?? null;
}

export async function ownedConversation(userId: string, conversationId: string) {
  const [conversation] = await getDb()
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, conversationId), eq(conversations.ownerUserId, userId)))
    .limit(1);
  return conversation ?? null;
}

export async function listChats(userId: string) {
  const threads = await getDb()
    .select()
    .from(conversations)
    .where(eq(conversations.ownerUserId, userId))
    .orderBy(desc(conversations.createdAt));
  const started = await conversationsWithMessages(threads.map((thread) => thread.id));
  return threads.filter((thread) => started.has(thread.id)).map((thread) => ({
    id: thread.id,
    title: thread.title,
    when: formatChatWhen(thread.createdAt),
  }));
}

export async function openNewChat(userId: string) {
  const blanks = await getDb()
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.ownerUserId, userId), inArray(conversations.title, ["New chat", "New conversation"])))
    .orderBy(desc(conversations.createdAt));
  if (blanks.length > 0) {
    const used = await getDb()
      .select({ conversationId: messages.conversationId })
      .from(messages)
      .where(
        inArray(
          messages.conversationId,
          blanks.map((item) => item.id),
        ),
      );
    const spoken = new Set(used.map((item) => item.conversationId));
    const empty = blanks.find((item) => !spoken.has(item.id));
    if (empty) return empty.id;
  }
  const created = await createBlankChat(userId);
  return created.conversationId;
}

export async function createBlankChat(userId: string) {
  return createChatbot({
    userId,
    name: "Chat",
    instructions: "Help the teacher with what they ask in this conversation.",
    model: null,
    title: "New chat",
  });
}

export async function createChatbot(input: {
  userId: string;
  name: string;
  instructions: string;
  model: string | null;
  title?: string;
}) {
  return getDb().transaction(async (tx) => {
    const [agent] = await tx
      .insert(agents)
      .values({
        ownerUserId: input.userId,
        name: input.name,
        systemPrompt: input.instructions,
        provider: "openai",
        model: input.model,
      })
      .returning({ id: agents.id });
    if (!agent) throw new Error("save");
    const [conversation] = await tx
      .insert(conversations)
      .values({
        ownerUserId: input.userId,
        title: input.title ?? "New conversation",
        kind: "solo",
        provider: "openai",
        model: input.model,
      })
      .returning({ id: conversations.id });
    if (!conversation) throw new Error("save");
    await tx.insert(conversationParticipants).values({
      conversationId: conversation.id,
      participantType: "agent",
      participantId: agent.id,
    });
    return { agentId: agent.id, conversationId: conversation.id };
  });
}

export async function createConversation(input: { userId: string; agentId: string; model: string | null }) {
  return getDb().transaction(async (tx) => {
    const [conversation] = await tx
      .insert(conversations)
      .values({
        ownerUserId: input.userId,
        title: "New conversation",
        kind: "solo",
        provider: "openai",
        model: input.model,
      })
      .returning({ id: conversations.id });
    if (!conversation) throw new Error("save");
    await tx.insert(conversationParticipants).values({
      conversationId: conversation.id,
      participantType: "agent",
      participantId: input.agentId,
    });
    return conversation.id;
  });
}

export async function saveMessage(input: {
  conversationId: string;
  authorType: "user" | "assistant";
  authorId: string | null;
  model?: string | null;
  parts: IncomingPart[];
}) {
  return getDb().transaction(async (tx) => {
    const [message] = await tx
      .insert(messages)
      .values({
        conversationId: input.conversationId,
        authorType: input.authorType,
        authorId: input.authorId,
        model: input.model ?? null,
      })
      .returning({ id: messages.id });
    if (!message) throw new Error("save");
    const inserted = await tx
      .insert(messageParts)
      .values(
        input.parts.map((part, position) => ({
          messageId: message.id,
          position,
          kind: part.kind,
          textContent: part.text,
          mimeType: part.mimeType,
          storageKey: part.filename,
        })),
      )
      .returning({ id: messageParts.id, position: messageParts.position });
    return {
      id: message.id,
      partIds: inserted.sort((left, right) => left.position - right.position).map((part) => part.id),
    };
  });
}

export async function saveFileLabel(input: {
  conversationId: string;
  messageId: string;
  partId: string;
  fileLabel: string;
}) {
  const label = input.fileLabel.replace(/\s+/g, " ").trim().slice(0, 240);
  if (!label) return false;
  const [message] = await getDb()
    .select({ id: messages.id, authorType: messages.authorType })
    .from(messages)
    .where(and(eq(messages.id, input.messageId), eq(messages.conversationId, input.conversationId)))
    .limit(1);
  if (!message || message.authorType !== "user") return false;
  const [part] = await getDb()
    .select({ id: messageParts.id, filename: messageParts.storageKey })
    .from(messageParts)
    .where(and(eq(messageParts.id, input.partId), eq(messageParts.messageId, message.id), isNull(messageParts.fileLabel)))
    .limit(1);
  if (!part?.filename) return false;
  await getDb().update(messageParts).set({ fileLabel: label }).where(and(eq(messageParts.id, part.id), isNull(messageParts.fileLabel)));
  return true;
}

export async function saveFileReading(input: {
  conversationId: string;
  messageId: string;
  partId: string;
  fileReading: string;
}) {
  const reading = input.fileReading.trim().slice(0, 500_000);
  if (!reading) return false;
  const [message] = await getDb()
    .select({ id: messages.id, authorType: messages.authorType })
    .from(messages)
    .where(and(eq(messages.id, input.messageId), eq(messages.conversationId, input.conversationId)))
    .limit(1);
  if (!message || message.authorType !== "user") return false;
  const [part] = await getDb()
    .select({ id: messageParts.id, filename: messageParts.storageKey })
    .from(messageParts)
    .where(and(eq(messageParts.id, input.partId), eq(messageParts.messageId, message.id), isNull(messageParts.fileReading)))
    .limit(1);
  if (!part?.filename) return false;
  await getDb().update(messageParts).set({ fileReading: reading }).where(and(eq(messageParts.id, part.id), isNull(messageParts.fileReading)));
  return true;
}

export async function conversationAgent(userId: string, conversationId: string) {
  const [participant] = await getDb()
    .select({ participantId: conversationParticipants.participantId })
    .from(conversationParticipants)
    .where(
      and(
        eq(conversationParticipants.conversationId, conversationId),
        eq(conversationParticipants.participantType, "agent"),
      ),
    )
    .limit(1);
  if (!participant) return null;
  return ownedAgent(userId, participant.participantId);
}

export async function conversationMessages(conversationId: string) {
  const rows = await getDb()
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.createdAt));
  if (rows.length === 0) return [];
  const parts = await getDb()
    .select()
    .from(messageParts)
    .where(
      inArray(
        messageParts.messageId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(messageParts.position));
  return rows.map((row) => ({
    id: row.id,
    authorType: row.authorType,
    model: row.model,
    when: new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(row.createdAt),
    parts: parts
      .filter((part) => part.messageId === row.id)
      .map((part) => ({
        kind: part.kind,
        text: part.textContent ?? "",
        mimeType: part.mimeType,
        filename: part.storageKey,
        id: part.id,
        fileLabel: part.fileLabel,
        fileReading: part.fileReading,
      })),
  }));
}
