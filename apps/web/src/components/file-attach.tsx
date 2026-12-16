"use client";

import { useState, type ReactNode } from "react";
import { acceptTeacherFile, type TeacherAttachment } from "../lib/teacher-files";

function readDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error("That file is empty."));
    reader.readAsDataURL(file);
  });
}

function useTeacherPick(files: TeacherAttachment[], onChange: (files: TeacherAttachment[]) => void) {
  const [notice, setNotice] = useState("");

  async function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    try {
      const dataUrl = await readDataUrl(picked);
      const result = acceptTeacherFile({ name: picked.name, dataUrl, existingNames: files.map((file) => file.filename) });
      if (!result.ok) {
        setNotice(result.error);
        return;
      }
      setNotice("");
      onChange([...files, result.file]);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "That file is empty.");
    }
  }

  return { notice, onPick };
}

export function FileAttach({
  files,
  onChange,
  disabled,
}: {
  files: TeacherAttachment[];
  onChange: (files: TeacherAttachment[]) => void;
  disabled?: boolean;
}) {
  const { notice, onPick } = useTeacherPick(files, onChange);

  return (
    <div className="file-attach">
      <label className="file-attach-pick">
        Attach a file
        <input
          type="file"
          accept=".docx,.xlsx,.pptx,.pdf,.txt,.csv,.md,.png,.jpg,.jpeg"
          disabled={disabled}
          onChange={(event) => void onPick(event)}
        />
      </label>
      {files.length > 0 ? (
        <ul className="file-attach-list">
          {files.map((file, index) => (
            <li key={`${file.filename}-${index}`}>
              <span>{file.filename}</span>
              <button
                type="button"
                className="quiet"
                disabled={disabled}
                onClick={() => onChange(files.filter((_, item) => item !== index))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {notice ? <p className="file-attach-notice">{notice}</p> : null}
    </div>
  );
}

export function ChatAttach({
  files,
  onChange,
  disabled,
  children,
}: {
  files: TeacherAttachment[];
  onChange: (files: TeacherAttachment[]) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const { notice, onPick } = useTeacherPick(files, onChange);

  return (
    <>
      {files.length > 0 || notice ? (
        <div className="wa-file-line">
          {files.map((file, index) => (
            <span key={`${file.filename}-${index}`}>
              {file.filename}
              <button type="button" disabled={disabled} onClick={() => onChange(files.filter((_, item) => item !== index))}>
                Remove
              </button>
            </span>
          ))}
          {notice ? <span className="wa-file-note">{notice}</span> : null}
        </div>
      ) : null}
      <div className="wa-reply-bar">
        <label className="wa-icon-btn">
          <PlusIcon />
          <input
            type="file"
            accept=".docx,.xlsx,.pptx,.pdf,.txt,.csv,.md,.png,.jpg,.jpeg"
            aria-label="Add a file"
            disabled={disabled}
            onChange={(event) => void onPick(event)}
          />
        </label>
        {children}
      </div>
    </>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path fill="currentColor" d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5z" />
    </svg>
  );
}
