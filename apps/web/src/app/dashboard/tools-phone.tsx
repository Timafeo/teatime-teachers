"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { CreateToolModal } from "../../components/create-tool-modal";
import type { StoredConnection } from "../keys/key-manager";
import type { KeyOption } from "../../lib/providers";

export type PhoneApp = {
  id: string;
  name: string;
  summary: string;
  href: string;
  image?: string;
};

export type PhoneChat = {
  id: string;
  title: string;
  detail: string;
  href: string;
};

type Note = {
  title: string;
  body: string;
  action?: { label: string; href?: string; kind?: "create" };
};

export type ToolCreator = {
  userId: string;
  loginSalt: string;
  vaultSalt: string;
  connections: StoredConnection[];
  keyOptions: KeyOption[];
  selectedKey: string;
  personalOnly: boolean;
};

const chaiNote = {
  title: "~ Coming Soon: Chai ~",
  body: "This area will soon be a small chat window with “Chai”. Chai is an AI trained in all Teatime Teacher tools and can provide real-world guidance to figure out what tools might help you best.",
};

const palettes = [
  ["#6cb6ff", "#ffe08a"],
  ["#ffb086", "#7d6cf6"],
  ["#8ee0b2", "#3d6bff"],
  ["#ffd0e0", "#f08a3c"],
  ["#c9b6ff", "#2f6fed"],
  ["#ffe38a", "#5b4db8"],
  ["#9ad7ff", "#f25f5c"],
  ["#d6f5c9", "#1f4e89"],
];

function hashSeed(seed: string) {
  let hash = 0;
  for (const char of seed) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return hash;
}

type Mark =
  | "book"
  | "page"
  | "quiz"
  | "screen"
  | "exam"
  | "calendar"
  | "grid"
  | "check"
  | "ticket"
  | "clipboard"
  | "people"
  | "chat"
  | "face"
  | "star"
  | "picture";

const toolMarks: Record<string, { palette: number; mark: Mark }> = {
  "eal-adjuster": { palette: 1, mark: "book" },
  "assessment-generator": { palette: 2, mark: "quiz" },
  "content-generator": { palette: 7, mark: "page" },
  "screen-monitor": { palette: 6, mark: "screen" },
  "exam-builder": { palette: 0, mark: "exam" },
  "lesson-planner": { palette: 3, mark: "calendar" },
  "rubric-maker": { palette: 4, mark: "grid" },
  "work-feedback": { palette: 5, mark: "check" },
  "exit-ticket": { palette: 1, mark: "ticket" },
  "substitute-plan": { palette: 2, mark: "clipboard" },
  "group-maker": { palette: 7, mark: "people" },
  "classroom-chatbot": { palette: 0, mark: "chat" },
};

const hashedMarks: Mark[] = ["book", "page", "face", "star", "picture", "chat"];

function MarkShape({ mark, ink, back }: { mark: Mark; ink: string; back: string }) {
  if (mark === "book") {
    return (
      <>
        <path d="M12 18h24c5 0 8 2 12 2s7-2 12-2h8v34h-8c-5 0-8 3-12 3s-7-3-12-3H12V18z" />
        <path d="M40 20v34" stroke="#fff" strokeWidth="2" />
      </>
    );
  }
  if (mark === "page") {
    return (
      <>
        <rect x="22" y="10" width="36" height="46" rx="4" fill="#fff" />
        <rect x="28" y="20" width="24" height="4" rx="2" />
        <rect x="28" y="30" width="18" height="4" rx="2" />
        <rect x="28" y="40" width="22" height="4" rx="2" />
      </>
    );
  }
  if (mark === "quiz") {
    return (
      <>
        <rect x="18" y="10" width="44" height="44" rx="5" fill="#fff" />
        <circle cx="30" cy="22" r="4" />
        <rect x="38" y="20" width="16" height="4" rx="2" />
        <circle cx="30" cy="33" r="4" />
        <rect x="38" y="31" width="14" height="4" rx="2" />
        <circle cx="30" cy="44" r="4" />
        <rect x="38" y="42" width="12" height="4" rx="2" />
      </>
    );
  }
  if (mark === "screen") {
    return (
      <>
        <rect x="10" y="10" width="60" height="38" rx="4" fill="#fff" />
        <rect x="14" y="14" width="52" height="30" rx="2" />
        <circle cx="22" cy="22" r="2.4" fill="#fff" />
        <rect x="34" y="48" width="12" height="5" />
        <rect x="24" y="53" width="32" height="4" rx="2" />
      </>
    );
  }
  if (mark === "exam") {
    return (
      <>
        <rect x="16" y="10" width="48" height="46" rx="4" fill="#fff" />
        <rect x="24" y="20" width="6" height="6" rx="1" />
        <rect x="34" y="21" width="22" height="4" rx="2" />
        <rect x="24" y="32" width="6" height="6" rx="1" />
        <rect x="34" y="33" width="18" height="4" rx="2" />
        <rect x="24" y="44" width="6" height="6" rx="1" />
        <rect x="34" y="45" width="20" height="4" rx="2" />
      </>
    );
  }
  if (mark === "calendar") {
    return (
      <>
        <rect x="16" y="16" width="48" height="40" rx="5" fill="#fff" />
        <rect x="16" y="16" width="48" height="12" />
        <rect x="28" y="10" width="5" height="12" rx="2" />
        <rect x="47" y="10" width="5" height="12" rx="2" />
        <circle cx="28" cy="40" r="3" />
        <circle cx="40" cy="40" r="3" />
        <circle cx="52" cy="40" r="3" />
        <circle cx="28" cy="50" r="3" />
        <circle cx="40" cy="50" r="3" />
        <circle cx="52" cy="50" r="3" />
      </>
    );
  }
  if (mark === "grid") {
    return (
      <>
        <rect x="14" y="12" width="52" height="40" rx="3" fill="#fff" />
        <path d="M14 25h52M14 38h52M31 12v40M49 12v40" fill="none" stroke={ink} strokeWidth="2.5" />
      </>
    );
  }
  if (mark === "check") {
    return (
      <>
        <rect x="18" y="12" width="44" height="42" rx="4" fill="#fff" />
        <rect x="26" y="20" width="22" height="4" rx="2" />
        <rect x="26" y="28" width="16" height="4" rx="2" />
        <path d="M28 40l6 6 16-16" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </>
    );
  }
  if (mark === "ticket") {
    return (
      <>
        <rect x="12" y="18" width="56" height="32" rx="4" fill="#fff" />
        <circle cx="12" cy="34" r="5" fill={back} />
        <circle cx="68" cy="34" r="5" fill={back} />
        <path d="M40 18v32" stroke={back} strokeWidth="2" strokeDasharray="3 3" />
        <rect x="20" y="28" width="14" height="3" rx="1.5" />
        <rect x="20" y="36" width="10" height="3" rx="1.5" />
      </>
    );
  }
  if (mark === "clipboard") {
    return (
      <>
        <rect x="20" y="16" width="40" height="42" rx="4" fill="#fff" />
        <rect x="32" y="10" width="16" height="12" rx="3" />
        <rect x="36" y="13" width="8" height="6" rx="2" fill="#fff" />
        <rect x="28" y="30" width="24" height="3" rx="1.5" />
        <rect x="28" y="38" width="18" height="3" rx="1.5" />
        <rect x="28" y="46" width="20" height="3" rx="1.5" />
      </>
    );
  }
  if (mark === "people") {
    return (
      <>
        <circle cx="22" cy="22" r="7" fill="#fff" />
        <circle cx="40" cy="18" r="8" fill="#fff" />
        <circle cx="58" cy="22" r="7" fill="#fff" />
        <rect x="14" y="32" width="16" height="18" rx="8" />
        <rect x="32" y="30" width="16" height="20" rx="8" />
        <rect x="50" y="32" width="16" height="18" rx="8" />
      </>
    );
  }
  if (mark === "chat") {
    return (
      <>
        <path d="M14 12h40a8 8 0 0 1 8 8v16a8 8 0 0 1-8 8H34l-12 12V44h-8a8 8 0 0 1-8-8V20a8 8 0 0 1 8-8z" fill="#fff" />
        <circle cx="30" cy="28" r="3" />
        <circle cx="42" cy="28" r="3" />
        <circle cx="54" cy="28" r="3" />
      </>
    );
  }
  if (mark === "face") {
    return (
      <>
        <circle cx="40" cy="28" r="16" fill="#fff" />
        <circle cx="34" cy="26" r="2.2" />
        <circle cx="46" cy="26" r="2.2" />
        <path d="M32 34c3 4 13 4 16 0" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
      </>
    );
  }
  if (mark === "star") {
    return <path d="M40 12l6 14h15l-12 9 5 15-14-9-14 9 5-15-12-9h15z" />;
  }
  return (
    <>
      <rect x="16" y="16" width="48" height="34" rx="6" fill="#fff" />
      <path d="M26 40l8-10 8 8 6-6 10 8v4H26z" />
      <circle cx="30" cy="26" r="4" />
    </>
  );
}

function AppMark({ seed, name }: { seed: string; name: string }) {
  const hash = hashSeed(seed);
  const chosen = toolMarks[seed];
  const [back, ink] = palettes[chosen?.palette ?? hash % palettes.length];
  const mark = chosen?.mark ?? hashedMarks[hash % hashedMarks.length];
  return (
    <svg className="app-mark" viewBox="0 0 80 80" aria-hidden="true">
      <rect width="80" height="80" fill={back} />
      <g fill={ink}>
        <MarkShape mark={mark} ink={ink} back={back} />
      </g>
      <title>{name}</title>
    </svg>
  );
}

function AppTile({ app, onShow }: { app: PhoneApp; onShow: (note: Note) => void }) {
  return (
    <Link
      className="app-tile"
      href={app.href}
      onMouseEnter={() => onShow({ title: app.name, body: app.summary })}
      onFocus={() => onShow({ title: app.name, body: app.summary })}
    >
      <span className="app-art">
        {app.image ? <img src={app.image} alt="" /> : <AppMark seed={app.id} name={app.name} />}
        <span className="app-caption">{app.name}</span>
      </span>
    </Link>
  );
}

export function ToolsPhone({
  apps,
  chats,
  custom,
  assigned,
  customClosed,
  creator,
}: {
  apps: PhoneApp[];
  chats: PhoneChat[];
  custom: PhoneApp[];
  assigned: PhoneApp[];
  customClosed: boolean;
  creator: ToolCreator | null;
}) {
  const areaNotes: Note[] = [
    {
      title: "Teatime Apps",
      body: "Custom tailored apps that integrate AI and a variety of other technologies to provide unique and powerful tools for every teacher.",
    },
    {
      title: "Expert-driven Chatrooms",
      body: "Using our Modular Experts Framework, each chatbot self-teaches and adapts to your needs.",
      action: { href: "/chat", label: "Open Teatime Chat" },
    },
    customClosed
      ? {
          title: "Your Apps",
          body: "Your school has not connected this tool to your account.",
        }
      : {
          title: "Your Apps, Your Way",
          body: "Create your own AI tools specific to your needs. All it takes is one click!",
          action: { kind: "create", label: "Create your own app" },
        },
  ];
  const [panel, setPanel] = useState(0);
  const [note, setNote] = useState<Note>(areaNotes[0]);
  const [creating, setCreating] = useState(false);

  function choosePanel(index: number) {
    setPanel(index);
    setNote(areaNotes[index]);
  }

  const tabs = [
    { id: "teatime-apps", label: "Teatime Apps" },
    { id: "your-chats", label: "Your Chats" },
    { id: "your-apps", label: "Your Apps" },
  ];

  return (
    <>
    <div className="wave-box" aria-hidden="true">
      <div className="wave" />
      <div className="wave" />
      <div className="wave" />
    </div>
    <div className="tools-stage">
      <div className="tablet">
        <div className="tablet-screen">
          <div className="titlebox">
            <div className="switch-toggle switch-candy" role="radiogroup" aria-label="Tool areas">
              {tabs.map((tab, index) => (
                <Fragment key={tab.id}>
                  <input
                    checked={panel === index}
                    id={tab.id}
                    name="tool-panel"
                    type="radio"
                    onChange={() => choosePanel(index)}
                  />
                  <label htmlFor={tab.id}>{tab.label}</label>
                </Fragment>
              ))}
              <a />
            </div>
          </div>
          <div className="phone-window">
            <div className="phone-track" style={{ transform: `translateX(-${panel * 33.3333}%)` }}>
              <section className="phone-panel" role="tabpanel" aria-label="Teatime Apps">
                {apps.length === 0 ? (
                  <p className="phone-empty">Your school has not connected any tools to your account.</p>
                ) : (
                  <div className="app-grid">
                    {apps.map((app) => (
                      <AppTile app={app} key={app.id} onShow={setNote} />
                    ))}
                  </div>
                )}
              </section>
              <section className="phone-panel" role="tabpanel" aria-label="Your Chats">
                <div className="chat-list">
                  <Link className="chat-row" href="/chat">
                    <img className="chat-plus" src="/brand/plus.png" alt="" />
                    <span>New Chat</span>
                  </Link>
                  {chats.slice(0, 9).map((chat) => (
                    <Link className="chat-row" href={chat.href} key={chat.id}>
                      <span className="chat-avatar">
                        <AppMark seed={chat.id} name={chat.title} />
                      </span>
                      <span>{chat.title}</span>
                    </Link>
                  ))}
                </div>
              </section>
              <section className="phone-panel" role="tabpanel" aria-label="Your Apps">
                {customClosed ? (
                  <p className="phone-empty">Your school has not connected this tool to your account.</p>
                ) : (
                  <div className="app-grid">
                    <button
                      className="app-tile"
                      type="button"
                      onClick={() => setCreating(true)}
                      onMouseEnter={() => setNote(areaNotes[2])}
                      onFocus={() => setNote(areaNotes[2])}
                    >
                      <span className="app-art create-art">
                        <img src="/brand/plus.png" alt="" />
                        <span className="app-caption">Create your own app!</span>
                      </span>
                    </button>
                    {custom.map((app) => (
                      <AppTile app={app} key={app.id} onShow={setNote} />
                    ))}
                    {assigned.map((app) => (
                      <AppTile app={app} key={app.id} onShow={setNote} />
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      </div>
      <aside className="note-column">
        <article className="note-card">
          <h2>{note.title}</h2>
          <p>{note.body}</p>
          {note.action?.kind === "create" ? (
            <button className="note-action" type="button" onClick={() => setCreating(true)}>
              {note.action.label}
            </button>
          ) : note.action?.href ? (
            <Link className="note-action" href={note.action.href}>
              {note.action.label}
            </Link>
          ) : null}
        </article>
        <article className="note-card">
          <h2>{chaiNote.title}</h2>
          <p>{chaiNote.body}</p>
        </article>
      </aside>
    </div>
    {creating && creator ? (
      <CreateToolModal {...creator} onClose={() => setCreating(false)} />
    ) : null}
    </>
  );
}
