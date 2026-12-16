import Link from "next/link";
import { redirect } from "next/navigation";
import { customToolReach, keyChoices, teacherAwaitingKeys } from "../../../../lib/account-access";
import { AwaitingKeysNotice } from "../../../../components/awaiting-keys";
import { PersonalKeysNotice } from "../../../../components/key-dock";
import { saltsForUser } from "../../../../lib/auth-request";
import { personalConnections } from "../../../../lib/personal-key";
import { getCurrentUser } from "../../../../lib/session";
import { ToolDesigner } from "../designer";

export default async function NewCustomToolPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const salts = await saltsForUser(user.id);
  if (!salts) redirect("/login");
  if (await teacherAwaitingKeys(user.id)) {
    return (
      <main>
        <p className="eyebrow">My Tools</p>
        <h1>Describe a tool</h1>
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
    <main>
      <p className="eyebrow">My Tools</p>
      <h1>Describe a tool</h1>
      {reach === "closed" ? (
        <p>Your school has not connected this tool to your account.</p>
      ) : (
        <>
          <p>Say what you usually ask an assistant to do. The tool is saved to your account, and you can use it right away.</p>
          {reach === "personal" ? <PersonalKeysNotice /> : null}
          {options.length === 0 ? (
            <p className="notice">
              Add a key before you can describe a tool. <Link href="/settings?section=keys">Add one</Link>
            </p>
          ) : (
            <ToolDesigner
              userId={user.id}
              loginSalt={salts.loginSalt}
              vaultSalt={salts.vaultSalt}
              connections={connections}
              keyOptions={options}
              selectedKey={selectedKey}
            />
          )}
        </>
      )}
    </main>
  );
}
