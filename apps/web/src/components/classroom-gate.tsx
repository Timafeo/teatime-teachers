import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { keyChoices, teacherAwaitingKeys, visibleClassroomTools } from "../lib/account-access";
import { saltsForUser } from "../lib/auth-request";
import { personalConnections } from "../lib/personal-key";
import { getCurrentUser } from "../lib/session";
import { AwaitingKeysNotice } from "./awaiting-keys";
import { PersonalKeysNotice } from "./key-dock";
import { ToolStage } from "./tool-stage";
import type { StoredConnection } from "../app/keys/key-manager";
import type { KeyOption } from "../lib/providers";

export type ClassroomFormProps = {
  userId: string;
  loginSalt: string;
  vaultSalt: string;
  connections: StoredConnection[];
  keyOptions: KeyOption[];
  selectedKey: string;
};

export async function ClassroomGate({
  toolId,
  title,
  form,
}: {
  toolId: string;
  title: string;
  form: (props: ClassroomFormProps) => ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const salts = await saltsForUser(user.id);
  if (!salts) redirect("/login");
  if (await teacherAwaitingKeys(user.id)) {
    return (
      <main>
        <p className="eyebrow">Tool</p>
        <h1>{title}</h1>
        <AwaitingKeysNotice />
      </main>
    );
  }
  const openTools = await visibleClassroomTools(user.id);
  const tool = openTools.find((item) => item.id === toolId);
  if (!tool) {
    return (
      <main>
        <p className="eyebrow">Tool</p>
        <h1>{title}</h1>
        <p>Your school has not connected this tool to your account.</p>
        <p>
          <Link href="/dashboard">Back to your tools</Link>
        </p>
      </main>
    );
  }

  const [stored, choices] = await Promise.all([personalConnections(user.id), keyChoices(user.id)]);
  const options = tool.personalOnly ? choices.options.filter((option) => option.source === "personal") : choices.options;
  const selectedKey = options.some((option) => option.id === choices.selectedId) ? choices.selectedId : (options[0]?.id ?? "");

  return (
    <ToolStage toolId={toolId}>
      <h1 className="tool-title">{title}</h1>
      {tool.personalOnly ? <PersonalKeysNotice /> : null}
      {options.length === 0 ? (
        <p className="notice">
          This tool needs a key. <Link href="/settings?section=keys">Add one</Link>
        </p>
      ) : (
        form({
          userId: user.id,
          loginSalt: salts.loginSalt,
          vaultSalt: salts.vaultSalt,
          connections: stored,
          keyOptions: options,
          selectedKey,
        })
      )}
    </ToolStage>
  );
}
