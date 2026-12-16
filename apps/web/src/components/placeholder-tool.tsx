import Link from "next/link";
import { redirect } from "next/navigation";
import { visibleClassroomTools } from "../lib/account-access";
import { getCurrentUser } from "../lib/session";
import { ToolStage } from "./tool-stage";

export async function PlaceholderTool({ toolId, title }: { toolId: string; title: string }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const open = await visibleClassroomTools(user.id);
  if (!open.some((tool) => tool.id === toolId)) {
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

  return (
    <ToolStage toolId={toolId}>
      <h1 className="tool-title">{title}</h1>
      <div className="tool-card" />
    </ToolStage>
  );
}
