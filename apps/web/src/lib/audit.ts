import { adminActions, getDb } from "@teatime/db";

const actions = new Set([
  "privilege_change",
  "membership_change",
  "key_rotation",
  "tool_assignment",
  "role_assignment",
  "access_change",
]);

export async function writeAudit(input: {
  actorUserId: string;
  action: string;
  targetLabel: string;
  beforeValue?: string | null;
  afterValue?: string | null;
}) {
  if (!actions.has(input.action)) return;
  const targetLabel = input.targetLabel.replace(/\s+/g, " ").trim().slice(0, 160);
  if (!targetLabel) return;
  const clip = (value: string | null | undefined) => {
    const clean = value?.replace(/\s+/g, " ").trim() ?? "";
    return clean ? clean.slice(0, 80) : null;
  };
  await getDb().insert(adminActions).values({
    actorUserId: input.actorUserId,
    action: input.action,
    targetLabel,
    beforeValue: clip(input.beforeValue),
    afterValue: clip(input.afterValue),
  });
}
