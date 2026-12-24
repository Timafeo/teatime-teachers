"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { KeyOption } from "../lib/providers";
import { publicPath } from "../lib/public-path";

type KeyDockContextValue = {
  options: KeyOption[];
  activeId: string;
  personalOnly: boolean;
  choose: (id: string) => Promise<void>;
  setPersonalOnly: (value: boolean) => void;
};

const KeyDockContext = createContext<KeyDockContextValue | null>(null);

function activeKey(options: KeyOption[], savedId: string, personalOnly: boolean) {
  const usable = personalOnly ? options.filter((option) => option.source === "personal") : options;
  if (usable.some((option) => option.id === savedId)) return savedId;
  const provider = savedId.split(":")[0];
  return usable.find((option) => option.provider === provider)?.id ?? usable[0]?.id ?? "";
}

export function useLiveKey(fallback: string, allowed: { id: string }[]) {
  const dock = useContext(KeyDockContext);
  const wanted = dock?.activeId || fallback;
  if (allowed.some((option) => option.id === wanted)) return wanted;
  if (allowed.some((option) => option.id === fallback)) return fallback;
  return allowed[0]?.id ?? fallback;
}

export function PersonalKeysNotice() {
  const setPersonalOnly = useContext(KeyDockContext)?.setPersonalOnly;
  useEffect(() => {
    setPersonalOnly?.(true);
    return () => setPersonalOnly?.(false);
  }, [setPersonalOnly]);
  return null;
}

export function KeyDock({
  options,
  selectedId,
  children,
}: {
  options: KeyOption[];
  selectedId: string;
  children: ReactNode;
}) {
  const path = usePathname();
  const panel = useRef<HTMLDivElement>(null);
  const [savedId, setSavedId] = useState(selectedId);
  const savedRef = useRef(selectedId);
  savedRef.current = savedId;
  const [personalOnly, setPersonalOnly] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const activeId = activeKey(options, savedId, personalOnly);

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!panel.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("click", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = useCallback(
    async (id: string) => {
      if (personalOnly && !id.endsWith(":personal")) return;
      const previous = savedRef.current;
      setError("");
      setSavedId(id);
      const response = await fetch(publicPath("/api/account/key-choice"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ choice: id }),
      });
      const body = (await response.json().catch(() => null)) as { choice?: string; error?: string } | null;
      if (!response.ok || !body?.choice) {
        setSavedId(previous);
        setError(body?.error || "That choice could not be saved.");
        return;
      }
      setSavedId(body.choice);
    },
    [personalOnly],
  );

  const value = useMemo(
    () => ({ options, activeId, personalOnly, choose, setPersonalOnly }),
    [options, activeId, personalOnly, choose],
  );

  return (
    <KeyDockContext.Provider value={value}>
      {children}
      <div className={path.startsWith("/chat/") ? "key-dock on-chat" : "key-dock"} ref={panel}>
        {open ? (
          <div className="key-dock-panel" role="radiogroup" aria-label="Active key">
            {personalOnly ? <p>Your school turned this tool off, so this page is using your personal keys.</p> : null}
            <p className="key-dock-title">Active key</p>
            {options.length === 0 ? (
              <p>
                No keys yet. <Link href="/settings?section=keys">Add a key</Link>
              </p>
            ) : (
              options.map((option) => {
                const unavailable = personalOnly && option.source !== "personal";
                const selected = option.id === activeId;
                return (
                  <button
                    className="key-dock-option"
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={unavailable}
                    key={option.id}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (!unavailable) void choose(option.id);
                    }}
                  >
                    <span className="key-dock-mark" aria-hidden="true" />
                    {option.label}
                  </button>
                );
              })
            )}
            {error ? <p className="error">{error}</p> : null}
          </div>
        ) : personalOnly ? (
          <p className="key-dock-notice">Your school turned this tool off, so this page is using your personal keys.</p>
        ) : null}
        <button
          className="key-dock-button"
          type="button"
          aria-expanded={open}
          aria-label="Keys"
          onClick={() => setOpen((current) => !current)}
        >
          <KeyIcon />
        </button>
      </div>
    </KeyDockContext.Provider>
  );
}

function KeyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        fill="currentColor"
        d="M14.5 2a5.5 5.5 0 0 0-5.4 6.6L3 14.7V19h4.3l1.2-1.2h2.2l1.1-1.1v-2.2l1.1-1.1A5.5 5.5 0 1 0 14.5 2Zm1.8 4.2a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Z"
      />
    </svg>
  );
}
