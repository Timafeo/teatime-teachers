"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

export type ToolStep = {
  id: string;
  label: string;
  content: ReactNode;
};

const PREFIX = "autosave::";
const TOGGLE_PREFIX = "autosave_toggle::";

function storageKeyFor(key: string) {
  return `${PREFIX}${key}`;
}

function readEnabled(key: string) {
  const raw = window.localStorage.getItem(TOGGLE_PREFIX + key);
  if (raw === null) return true;
  return raw === "1";
}

function setControlValue(field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const prototype =
    field instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : field instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  setter?.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.dispatchEvent(new Event("change", { bubbles: true }));
}

function rememberedFields(form: HTMLFormElement) {
  return [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input, textarea, select")].filter(
    (field) => field.type !== "file" && field.type !== "password" && field.type !== "button" && field.type !== "submit" && !field.closest(".tool-autosave"),
  );
}

function missingNeeded(page: HTMLElement) {
  return [...page.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("[data-needed]")].filter((field) => !field.value.trim());
}

function wiggle(fields: Array<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
  for (const field of fields) {
    const mark = field.closest(".tool-field")?.querySelector(".tool-required");
    if (!(mark instanceof HTMLElement)) continue;
    mark.classList.remove("wiggle");
    void mark.offsetWidth;
    mark.classList.add("wiggle");
    window.setTimeout(() => mark.classList.remove("wiggle"), 2000);
  }
}

export function ToolWizard({
  storageKey,
  pages,
  generating = false,
  onSubmit,
}: {
  storageKey: string;
  pages: ToolStep[];
  generating?: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const root = useRef<HTMLFormElement>(null);
  const [index, setIndex] = useState(0);
  const [enabled, setEnabled] = useState(true);
  const [opened, setOpened] = useState(false);
  const page = Math.min(index, Math.max(pages.length - 1, 0));
  const resultPage = Math.max(pages.length - 1, 0);

  useEffect(() => {
    if (!generating) return;
    setOpened(true);
    setIndex(resultPage);
  }, [generating, resultPage]);

  useEffect(() => {
    setEnabled(readEnabled(storageKey));
  }, [storageKey]);

  useEffect(() => {
    const form = root.current;
    if (!form) return;
    const key = storageKeyFor(storageKey);

    const restore = () => {
      if (!readEnabled(storageKey)) return;
      const raw = window.localStorage.getItem(key);
      if (!raw) return;
      try {
        const data = JSON.parse(raw) as { form?: Record<string, string | null> };
        const saved = data.form ?? {};
        for (const field of rememberedFields(form)) {
          const name = field.name || field.id;
          if (!name || !(name in saved) || saved[name] == null) continue;
          if (field instanceof HTMLInputElement && field.type === "radio") {
            field.checked = field.value === saved[name];
            if (field.checked) field.dispatchEvent(new Event("change", { bubbles: true }));
            continue;
          }
          if (field instanceof HTMLInputElement && field.type === "checkbox") {
            field.checked = saved[name] === "1";
            field.dispatchEvent(new Event("change", { bubbles: true }));
            continue;
          }
          setControlValue(field, String(saved[name]));
        }
      } catch {
        window.localStorage.removeItem(key);
      }
    };

    const save = () => {
      if (!readEnabled(storageKey)) return;
      const data: Record<string, string | null> = {};
      const seen = new Set<string>();
      for (const field of rememberedFields(form)) {
        const name = field.name || field.id;
        if (!name || seen.has(name)) continue;
        seen.add(name);
        if (field.type === "radio") {
          const checked = form.querySelector<HTMLInputElement>(`input[type="radio"][name="${CSS.escape(name)}"]:checked`);
          data[name] = checked?.value ?? null;
          continue;
        }
        if (field instanceof HTMLInputElement && field.type === "checkbox") {
          data[name] = field.checked ? "1" : "0";
          continue;
        }
        data[name] = field.value;
      }
      window.localStorage.setItem(key, JSON.stringify({ form: data }));
    };

    restore();
    const timer = window.setTimeout(restore, 400);
    form.addEventListener("input", save);
    form.addEventListener("change", save);

    const onSubmit = (event: Event) => {
      const pagesInForm = [...form.querySelectorAll<HTMLElement>(".tool-page")];
      for (let position = 0; position < pagesInForm.length; position += 1) {
        const empty = missingNeeded(pagesInForm[position]);
        if (empty.length === 0) continue;
        event.preventDefault();
        event.stopPropagation();
        wiggle(empty);
        setIndex(position);
        return;
      }
    };
    form.addEventListener("submit", onSubmit, true);
    return () => {
      window.clearTimeout(timer);
      form.removeEventListener("input", save);
      form.removeEventListener("change", save);
      form.removeEventListener("submit", onSubmit, true);
    };
  }, [storageKey]);

  function allow(target: number) {
    if (pages.length > 1 && target >= resultPage && !opened) return;
    const form = root.current;
    if (!form || target <= page) {
      setIndex(Math.max(target, 0));
      return;
    }
    const pagesInForm = [...form.querySelectorAll<HTMLElement>(".tool-page")];
    for (let position = page; position < target; position += 1) {
      const empty = missingNeeded(pagesInForm[position]);
      if (empty.length === 0) continue;
      wiggle(empty);
      setIndex(position);
      return;
    }
    setIndex(target);
  }

  function clearSaved(event: { preventDefault(): void }) {
    event.preventDefault();
    const form = root.current;
    window.localStorage.removeItem(storageKeyFor(storageKey));
    if (!form) return;
    for (const field of rememberedFields(form)) {
      if (field.type === "radio" || field.type === "checkbox") continue;
      setControlValue(field, field instanceof HTMLSelectElement ? (field.options[0]?.value ?? "") : "");
    }
  }

  return (
    <form className="tool-wizard" ref={root} onSubmit={onSubmit}>
      <div className="tool-card">
        <div className="tool-autosave">
          <div className="tool-autosave-row">
            <label className="tool-switch">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(event) => {
                  const next = event.target.checked;
                  setEnabled(next);
                  window.localStorage.setItem(TOGGLE_PREFIX + storageKey, next ? "1" : "0");
                }}
              />
              <i />
            </label>
            <span>autosave</span>
          </div>
          <button className="tool-clear" type="button" onClick={clearSaved}>
            Clear All
          </button>
        </div>
        {pages.length > 1 ? (
          <div className="tool-steps">
            {pages.map((item, position) => (
              <button className="tool-step" key={item.id} type="button" onClick={() => allow(position)}>
                <span>{item.label}</span>
                <b className={position < page ? "tool-bullet done" : position === page ? "tool-bullet now" : "tool-bullet"}>
                  {position < page ? "✓" : position + 1}
                </b>
              </button>
            ))}
          </div>
        ) : null}
        <div className="tool-window">
          <div className="tool-track">
            {pages.map((item, position) => (
              <div className={position === page ? "tool-page is-on" : "tool-page"} key={item.id}>
                {item.content}
                {pages.length > 1 ? (
                  <div className="tool-nav">
                    {position > 0 ? (
                      <button type="button" onClick={() => allow(position - 1)}>
                        Previous
                      </button>
                    ) : null}
                    {position < resultPage ? (
                      <button
                        type={position === resultPage - 1 ? "submit" : "button"}
                        onClick={position === resultPage - 1 ? undefined : () => allow(position + 1)}
                      >
                        {position === resultPage - 1 ? "Submit" : "Next"}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>
    </form>
  );
}
