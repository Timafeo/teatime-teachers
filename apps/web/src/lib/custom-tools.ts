import { customToolFields, customTools, getDb, usageEvents } from "@teatime/db";
import { and, asc, desc, eq } from "drizzle-orm";
import type { ToolDraft } from "./custom-tool-input";

export async function listCustomTools(userId: string) {
  return getDb()
    .select({
      id: customTools.id,
      name: customTools.name,
      explanation: customTools.explanation,
    })
    .from(customTools)
    .where(eq(customTools.ownerUserId, userId))
    .orderBy(desc(customTools.updatedAt));
}

export async function customToolForOwner(userId: string, toolId: string) {
  const database = getDb();
  const [tool] = await database
    .select()
    .from(customTools)
    .where(eq(customTools.id, toolId))
    .limit(1);
  if (!tool || tool.ownerUserId !== userId) return null;
  const fields = await database
    .select({ id: customToolFields.id, label: customToolFields.label, required: customToolFields.required })
    .from(customToolFields)
    .where(eq(customToolFields.toolId, tool.id))
    .orderBy(asc(customToolFields.position));
  return { ...tool, fields };
}

export async function insertCustomTool(userId: string, draft: ToolDraft) {
  const database = getDb();
  return database.transaction(async (tx) => {
    const [tool] = await tx
      .insert(customTools)
      .values({
        ownerUserId: userId,
        name: draft.name,
        buttonLabel: draft.buttonLabel,
        explanation: draft.explanation,
        instructions: draft.instructions,
      })
      .returning({ id: customTools.id });
    if (!tool) return null;
    await tx.insert(customToolFields).values(
      draft.fields.map((field, position) => ({
        toolId: tool.id,
        position,
        label: field.label,
        required: field.required,
      })),
    );
    return tool.id;
  });
}

export async function replaceCustomTool(userId: string, toolId: string, draft: ToolDraft) {
  const database = getDb();
  return database.transaction(async (tx) => {
    const [tool] = await tx
      .update(customTools)
      .set({
        name: draft.name,
        buttonLabel: draft.buttonLabel,
        explanation: draft.explanation,
        instructions: draft.instructions,
        updatedAt: new Date(),
      })
      .where(and(eq(customTools.id, toolId), eq(customTools.ownerUserId, userId)))
      .returning({ id: customTools.id });
    if (!tool) return false;
    await tx.delete(customToolFields).where(eq(customToolFields.toolId, toolId));
    await tx.insert(customToolFields).values(
      draft.fields.map((field, position) => ({
        toolId,
        position,
        label: field.label,
        required: field.required,
      })),
    );
    return true;
  });
}

export async function setCustomToolColor(userId: string, toolId: string, color: string) {
  const [tool] = await getDb()
    .update(customTools)
    .set({ color, updatedAt: new Date() })
    .where(and(eq(customTools.id, toolId), eq(customTools.ownerUserId, userId)))
    .returning({ id: customTools.id });
  return Boolean(tool);
}

export async function renameCustomTool(userId: string, toolId: string, name: string) {
  const [tool] = await getDb()
    .update(customTools)
    .set({ name, updatedAt: new Date() })
    .where(and(eq(customTools.id, toolId), eq(customTools.ownerUserId, userId)))
    .returning({ id: customTools.id });
  return Boolean(tool);
}

export async function deleteCustomTool(userId: string, toolId: string) {
  const [tool] = await getDb()
    .delete(customTools)
    .where(and(eq(customTools.id, toolId), eq(customTools.ownerUserId, userId)))
    .returning({ id: customTools.id });
  return Boolean(tool);
}

export async function recordCustomToolUse(input: {
  userId: string;
  organizationId: string | null;
  toolId: string;
  connectionId: string | null;
  provider: string;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  status?: "completed" | "failed";
}) {
  await getDb().insert(usageEvents).values({
    userId: input.userId,
    organizationId: input.organizationId,
    connectionId: input.connectionId,
    toolId: input.toolId,
    provider: input.provider,
    model: input.model,
    inputTokens: input.inputTokens,
    outputTokens: input.outputTokens,
    status: input.status ?? "completed",
  });
}
