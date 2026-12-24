"use client";

import { useEffect, useState, type ReactNode } from "react";
import { publicPath } from "../lib/public-path";

export const toolPalette = [
  { id: "purple", value: "#5c1f9f" },
  { id: "blue", value: "#1d4e89" },
  { id: "teal", value: "#0f766e" },
  { id: "green", value: "#1b6b3a" },
  { id: "amber", value: "#b45309" },
  { id: "rose", value: "#9d174d" },
];

function fallbackColor(toolId: string) {
  let hash = 0;
  for (const char of toolId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return toolPalette[hash % toolPalette.length].value;
}

function readableColor(value: string | null | undefined, toolId: string) {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallbackColor(toolId);
}

export function ToolStage({
  toolId,
  savedColor,
  persist = false,
  settings,
  children,
}: {
  toolId: string;
  savedColor?: string | null;
  persist?: boolean;
  settings?: ReactNode;
  children: ReactNode;
}) {
  const [color, setColor] = useState(readableColor(savedColor, toolId));
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (persist) return;
    const stored = window.localStorage.getItem(`tool-color:${toolId}`);
    if (stored && /^#[0-9a-fA-F]{6}$/.test(stored)) setColor(stored.toLowerCase());
  }, [persist, toolId]);

  async function choose(next: string) {
    setColor(next);
    if (!persist) {
      window.localStorage.setItem(`tool-color:${toolId}`, next);
      return;
    }
    const response = await fetch(publicPath(`/api/tools/mine/${toolId}`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "color", color: next }),
    });
    if (!response.ok) setColor(readableColor(savedColor, toolId));
  }

  return (
    <main className="tool-stage">
      <div className="wave-box tool-backdrop" style={{ background: color }} aria-hidden="true">
        <div className="wave" />
        <div className="wave" />
        <div className="wave" />
      </div>
      {children}
      <section className="tool-settings">
        <button
          className="tool-settings-toggle"
          type="button"
          aria-expanded={open}
          aria-controls="tool-settings-panel"
          onClick={() => setOpen((value) => !value)}
        >
          <span className={open ? "tool-caret is-open" : "tool-caret"} aria-hidden="true" />
          Tool settings
        </button>
        <div className="tool-settings-body" id="tool-settings-panel" hidden={!open}>
          <div>
            <p className="tool-setting-label">Background</p>
            <div className="tool-swatches">
              {toolPalette.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-label={item.id}
                  aria-pressed={color === item.value}
                  style={{ background: item.value }}
                  onClick={() => void choose(item.value)}
                />
              ))}
            </div>
          </div>
          {settings}
        </div>
      </section>
    </main>
  );
}
