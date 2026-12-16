import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { customToolReach, keyChoices, teacherAwaitingKeys } from "../../../../lib/account-access";
import { AwaitingKeysNotice } from "../../../../components/awaiting-keys";
import { PersonalKeysNotice } from "../../../../components/key-dock";
import { saltsForUser } from "../../../../lib/auth-request";
import { isUuid } from "../../../../lib/chat-input";
import { customToolForOwner } from "../../../../lib/custom-tools";
import { personalConnections } from "../../../../lib/personal-key";
import { getCurrentUser } from "../../../../lib/session";
import { ToolStage } from "../../../../components/tool-stage";
import { CustomToolSettings, ToolRunner } from "./tool-runner";

export default async function CustomToolPage({ params }: { params: Promise<{ toolId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { toolId } = await params;
  if (!isUuid(toolId)) notFound();
  const tool = await customToolForOwner(user.id, toolId);
  if (!tool) notFound();
  const salts = await saltsForUser(user.id);
  if (!salts) redirect("/login");
  if (await teacherAwaitingKeys(user.id)) {
    return (
      <main>
        <p className="eyebrow">My Tools</p>
        <h1>{tool.name}</h1>
        <AwaitingKeysNotice />
      </main>
    );
  }
  const [connections, choices, reach] = await Promise.all([
    personalConnections(user.id),
    keyChoices(user.id),
    customToolReach(user.id),
  ]);
  const options = reach === "personal" ? choices.options.filter((option) => option.source === "personal") : choices.options;
  const selectedKey = options.some((option) => option.id === choices.selectedId) ? choices.selectedId : (options[0]?.id ?? "");

  return (
    <ToolStage
      toolId={tool.id}
      savedColor={tool.color}
      persist
      settings={
        <CustomToolSettings
          userId={user.id}
          loginSalt={salts.loginSalt}
          vaultSalt={salts.vaultSalt}
          connections={connections}
          keyOptions={options}
          selectedKey={selectedKey}
          tool={{
            id: tool.id,
            name: tool.name,
            buttonLabel: tool.buttonLabel,
            explanation: tool.explanation,
            instructions: tool.instructions,
            fields: tool.fields,
          }}
        />
      }
    >
      <h1 className="tool-title">{tool.name}</h1>
      {reach === "closed" ? (
        <p>Your school has not connected this tool to your account.</p>
      ) : options.length === 0 ? (
        <p className="notice">
          Add a key before this tool can run. <Link href="/settings?section=keys">Add one</Link>
        </p>
      ) : (
        <>
          {reach === "personal" ? <PersonalKeysNotice /> : null}
        <ToolRunner
          userId={user.id}
          loginSalt={salts.loginSalt}
          vaultSalt={salts.vaultSalt}
          connections={connections}
          keyOptions={options}
          selectedKey={selectedKey}
          tool={{
            id: tool.id,
            name: tool.name,
            buttonLabel: tool.buttonLabel,
            explanation: tool.explanation,
            instructions: tool.instructions,
            fields: tool.fields,
          }}
        />
        </>
      )}
    </ToolStage>
  );
}
