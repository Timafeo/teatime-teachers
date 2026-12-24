"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { publicPath } from "../../lib/public-path";

export type ChatListItem = {
  id: string;
  title: string;
  when: string;
};

const ChatTitleContext = createContext<(title: string) => void>(() => {});

export function useChatTitle() {
  return useContext(ChatTitleContext);
}

export function ChatFrame({
  chats,
  activeId,
  children,
}: {
  chats: ChatListItem[];
  activeId: string | null;
  children: ReactNode;
}) {
  const [items, setItems] = useState(chats);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const shown = items.filter((chat) => chat.title.toLowerCase().includes(query.trim().toLowerCase()));

  function retitle(title: string) {
    if (!activeId) return;
    setItems((current) => {
      if (current.some((chat) => chat.id === activeId)) {
        return current.map((chat) => (chat.id === activeId ? { ...chat, title } : chat));
      }
      const when = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date());
      return [{ id: activeId, title, when }, ...current];
    });
  }

  async function createChat() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(publicPath("/api/chatbots"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blank: true }),
      });
      const body = (await response.json()) as { conversationId?: string; error?: string };
      if (!response.ok || !body.conversationId) throw new Error(body.error ?? "A new chat could not be started.");
      window.location.assign(publicPath(`/chat/${body.conversationId}`));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A new chat could not be started.");
      setBusy(false);
    }
  }

  return (
    <ChatTitleContext.Provider value={retitle}>
      <div className={activeId ? "wa has-chat" : "wa"}>
        <aside className="wa-side">
          <div className="wa-side-head">
            <Link className="wa-brand" href="/dashboard">
              <img className="wa-mark" src="/brand/teacup.png" alt="" />
              <span className="wa-title">Teatime Chat</span>
            </Link>
            <button className="wa-new" type="button" aria-label="New chat" onClick={() => void createChat()} disabled={busy}>
              <ChatIcon />
            </button>
          </div>
          <div className="wa-search">
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label="Search chats" />
          </div>
          {error ? <p className="error">{error}</p> : null}
          <div className="wa-list">
            {shown.length === 0 ? <p className="wa-none">{query.trim() ? "No matching chats." : "No chats yet."}</p> : null}
            {shown.map((chat) => (
              <Link className={chat.id === activeId ? "wa-row is-active" : "wa-row"} href={`/chat/${chat.id}`} key={chat.id}>
                <span className="wa-row-name">{chat.title}</span>
                <span className="wa-row-when">{chat.when}</span>
              </Link>
            ))}
          </div>
        </aside>
        <section className="wa-talk">{children}</section>
      </div>
    </ChatTitleContext.Provider>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path
        fill="currentColor"
        d="M4 4h11a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H9l-4 3v-3H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm14 4h1a2 2 0 0 1 2 2v8l-3-2h-6a2 2 0 0 1-2-2v-1h7a3 3 0 0 0 3-3V8z"
      />
    </svg>
  );
}
