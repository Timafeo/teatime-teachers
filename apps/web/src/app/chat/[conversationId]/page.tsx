import { notFound, redirect } from "next/navigation";
import { keyChoices, teacherAwaitingKeys } from "../../../lib/account-access";
import { AwaitingKeysNotice } from "../../../components/awaiting-keys";
import { saltsForUser } from "../../../lib/auth-request";
import { isUuid } from "../../../lib/chat-input";
import { conversationAgent, conversationMessages, listChats, ownedConversation } from "../../../lib/chat-store";
import { personalConnections } from "../../../lib/personal-key";
import { schoolServiceListsForUser } from "../../../lib/school-catalog";
import { getCurrentUser } from "../../../lib/session";
import { ChatFrame } from "../chat-frame";
import { ChatThread } from "./chat-thread";

export default async function ConversationPage({ params }: { params: Promise<{ conversationId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const salts = await saltsForUser(user.id);
  if (!salts) redirect("/login");
  if (await teacherAwaitingKeys(user.id)) {
    return (
      <main>
        <p className="eyebrow">Chat</p>
        <h1>Chat</h1>
        <AwaitingKeysNotice />
      </main>
    );
  }

  const { conversationId } = await params;
  if (!isUuid(conversationId)) notFound();
  const conversation = await ownedConversation(user.id, conversationId);
  if (!conversation) notFound();
  const agent = await conversationAgent(user.id, conversationId);
  if (!agent) notFound();

  const [stored, keys, chats, choices, services] = await Promise.all([
    conversationMessages(conversationId),
    personalConnections(user.id),
    listChats(user.id),
    keyChoices(user.id),
    schoolServiceListsForUser(user.id).catch(() => []),
  ]);

  return (
    <main className="wa-page">
      <ChatFrame chats={chats} activeId={conversation.id}>
        <ChatThread
          userId={user.id}
          loginSalt={salts.loginSalt}
          vaultSalt={salts.vaultSalt}
          connections={keys}
          conversationId={conversation.id}
          initialTitle={conversation.title}
          instructions={agent.systemPrompt}
          initialMessages={stored}
          keyOptions={choices.options}
          selectedKey={choices.selectedId}
          schoolModelIds={services.map((item) => ({ provider: item.provider, ids: item.ids }))}
        />
      </ChatFrame>
    </main>
  );
}
