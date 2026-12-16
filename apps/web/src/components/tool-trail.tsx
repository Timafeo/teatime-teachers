"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export type TrailItem = { id: string; message: string; state: "active" | "done" | "skip" };

export function mergeTrail(current: TrailItem[], item: TrailItem) {
  const index = current.findIndex((entry) => entry.id === item.id);
  if (index < 0) return [...current, item];
  const next = current.slice();
  next[index] = item;
  return next;
}

export function workPhrase(items: TrailItem[]) {
  const current = [...items].reverse().find((item) => item.id !== "completed");
  if (!current) return "Working on the result";
  if (current.state === "skip") return current.message;
  const task = current.message.charAt(0).toLowerCase() + current.message.slice(1);
  return `Working on ${task}`;
}

export function ToolWorkModal({ open, task }: { open: boolean; task: string }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    document.body.classList.add("tool-work-lock");
    return () => document.body.classList.remove("tool-work-lock");
  }, [open]);
  if (!open || !mounted) return null;
  return createPortal(
    <div className="modal-backdrop tool-work-backdrop" role="presentation">
      <div className="modal tool-work" role="dialog" aria-modal="true" aria-live="polite" aria-label="Working">
        <span className="tool-work-spin" aria-hidden="true" />
        <p>{task}</p>
      </div>
    </div>,
    document.body,
  );
}
