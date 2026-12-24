import { connections, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { recentConversations } from "../../lib/chat-store";
import { assignedTools, customToolReach, getAccountAccess, hasTeatimeAdmin, keyChoices, schoolProviders, teacherAwaitingKeys, visibleClassroomTools } from "../../lib/account-access";
import { AwaitingKeysNotice } from "../../components/awaiting-keys";
import { saltsForUser } from "../../lib/auth-request";
import { listCustomTools } from "../../lib/custom-tools";
import { personalConnections } from "../../lib/personal-key";
import { getCurrentUser } from "../../lib/session";
import { ToolsPhone } from "./tools-phone";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const access = await getAccountAccess(user.id);
  if (access?.privilege === "school_manager" && access.setupComplete === false) redirect("/school/setup");
  const [keyRows, recent, orgTools, classroomList, myTools, myToolsReach, awaiting, schoolReady, salts, storedKeys, choices, adminExists] = await Promise.all([
    getDb()
      .select({ id: connections.id })
      .from(connections)
      .where(and(eq(connections.ownerType, "user"), eq(connections.ownerId, user.id), eq(connections.custody, "personal")))
      .limit(1),
    recentConversations(user.id, 9),
    assignedTools(user.id),
    visibleClassroomTools(user.id),
    listCustomTools(user.id),
    customToolReach(user.id),
    teacherAwaitingKeys(user.id),
    access?.schoolId ? schoolProviders(access.schoolId).then((providers) => providers.size > 0) : Promise.resolve(false),
    saltsForUser(user.id),
    personalConnections(user.id),
    keyChoices(user.id),
    hasTeatimeAdmin(),
  ]);
  const options = myToolsReach === "personal" ? choices.options.filter((option) => option.source === "personal") : choices.options;
  const selectedKey = options.some((option) => option.id === choices.selectedId) ? choices.selectedId : (options[0]?.id ?? "");

  const appImages: Record<string, string> = {
    "report-card": "/brand/scholar.png",
  };

  return (
    <main className="tools-page">
      {!adminExists ? (
        <p className="notice">
          This copy has no Teatime admin yet. <Link href="/admin">Set up the first admin</Link>
        </p>
      ) : null}
      {awaiting ? <AwaitingKeysNotice /> : null}
      {!awaiting && keyRows.length === 0 && !schoolReady ? (
        <p className="notice">
          Add an OpenAI key before a tool can run. <Link href="/settings?section=keys">Set up a key</Link>
        </p>
      ) : null}
      <ToolsPhone
        apps={classroomList.map((tool) => ({
          id: tool.id,
          name: tool.name,
          summary: tool.summary,
          href: tool.href,
          image: appImages[tool.id],
        }))}
        chats={recent.map((item) => ({
          id: item.id,
          title: item.title,
          detail: `${item.name} · ${item.when}`,
          href: `/chat/${item.id}`,
        }))}
        custom={myTools.map((tool) => ({
          id: tool.id,
          name: tool.name,
          summary: tool.explanation,
          href: `/tools/mine/${tool.id}`,
        }))}
        assigned={orgTools.map((tool) => ({
          id: tool.id,
          name: tool.name,
          summary: "Assigned by your school.",
          href: `/tools/org/${tool.id}`,
        }))}
        customClosed={myToolsReach === "closed"}
        creator={
          salts
            ? {
                userId: user.id,
                loginSalt: salts.loginSalt,
                vaultSalt: salts.vaultSalt,
                connections: storedKeys,
                keyOptions: options,
                selectedKey,
                personalOnly: myToolsReach === "personal",
              }
            : null
        }
      />
    </main>
  );
}
