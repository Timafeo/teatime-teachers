import { redirect } from "next/navigation";
import { AwaitingKeysNotice } from "../../components/awaiting-keys";
import { teacherAwaitingKeys } from "../../lib/account-access";
import { openNewChat } from "../../lib/chat-store";
import { getCurrentUser } from "../../lib/session";

export default async function ChatPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (await teacherAwaitingKeys(user.id)) {
    return (
      <main>
        <p className="eyebrow">Chat</p>
        <h1>Chat</h1>
        <AwaitingKeysNotice />
      </main>
    );
  }
  redirect(`/chat/${await openNewChat(user.id)}`);
}
