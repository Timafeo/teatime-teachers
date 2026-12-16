import { notFound, redirect } from "next/navigation";
import { assignedTools, teacherAwaitingKeys } from "../../../../lib/account-access";
import { AwaitingKeysNotice } from "../../../../components/awaiting-keys";
import { isUuid } from "../../../../lib/chat-input";
import { getCurrentUser } from "../../../../lib/session";

export default async function OrganizationalToolPage({ params }: { params: Promise<{ toolId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (await teacherAwaitingKeys(user.id)) {
    return (
      <main>
        <p className="eyebrow">Organizational tool</p>
        <AwaitingKeysNotice />
      </main>
    );
  }
  const { toolId } = await params;
  if (!isUuid(toolId)) notFound();
  const tools = await assignedTools(user.id);
  const tool = tools.find((item) => item.id === toolId);
  if (!tool) notFound();

  return (
    <main>
      <p className="eyebrow">Organizational tool</p>
      <h1>{tool.name}</h1>
      <p>This tool does not have a form yet.</p>
    </main>
  );
}
