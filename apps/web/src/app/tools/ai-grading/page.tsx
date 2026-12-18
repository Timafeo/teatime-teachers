import Link from "next/link";
import { redirect } from "next/navigation";
import { keyChoices, teacherAwaitingKeys, visibleClassroomTools } from "../../../lib/account-access";
import { AwaitingKeysNotice } from "../../../components/awaiting-keys";
import { PersonalKeysNotice } from "../../../components/key-dock";
import { saltsForUser } from "../../../lib/auth-request";
import { gradingCopy } from "../../../lib/grading-copy";
import { personalConnections } from "../../../lib/personal-key";
import { getCurrentUser } from "../../../lib/session";
import { ToolStage } from "../../../components/tool-stage";
import { GradingForm } from "./grading-form";

export default async function AiGradingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const salts = await saltsForUser(user.id);
  if (!salts) redirect("/login");
  if (await teacherAwaitingKeys(user.id)) {
    return (
      <main>
        <p className="eyebrow">Tool</p>
        <h1>AI Powered Grading</h1>
        <AwaitingKeysNotice />
      </main>
    );
  }
  const openTools = await visibleClassroomTools(user.id);
  const tool = openTools.find((item) => item.id === "ai-grading");
  if (!tool) {
    return (
      <main>
        <p className="eyebrow">Tool</p>
        <h1>AI Powered Grading</h1>
        <p>{gradingCopy.closed}</p>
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
    <ToolStage toolId="ai-grading">
      <h1 className="tool-title">AI Powered Grading</h1>
      {tool.personalOnly ? <PersonalKeysNotice /> : null}
      {options.length === 0 ? (
        <p className="notice">
          This tool needs a key. <Link href="/settings?section=keys">Add one</Link>
        </p>
      ) : (
        <GradingForm
          userId={user.id}
          loginSalt={salts.loginSalt}
          vaultSalt={salts.vaultSalt}
          connections={stored}
          keyOptions={options}
          selectedKey={selectedKey}
        />
      )}
    </ToolStage>
  );
}
