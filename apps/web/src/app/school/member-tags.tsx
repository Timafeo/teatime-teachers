"use client";

import { useRef, useState } from "react";
import { publicPath } from "../../lib/public-path";

type Tag = { id: string; name: string };

export function MemberTags({
  userId,
  email,
  tags,
  schoolTags,
}: {
  userId: string;
  email: string;
  tags: Tag[];
  schoolTags: Tag[];
}) {
  const assignForm = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const owned = new Set(tags.map((tag) => tag.id));
  const available = schoolTags.filter((tag) => !owned.has(tag.id));

  return (
    <div className="member-tags">
      {tags.length > 0 ? (
        <ul className="tag-list">
          {tags.map((tag) => (
            <li key={tag.id}>
              {tag.name}
              <form action={publicPath("/api/school/tags")} method="post">
                <input type="hidden" name="intent" value="remove" />
                <input type="hidden" name="userId" value={userId} />
                <input type="hidden" name="email" value={email} />
                <input type="hidden" name="tagId" value={tag.id} />
                <button type="submit">Remove</button>
              </form>
            </li>
          ))}
        </ul>
      ) : null}
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value);
          setCreating(false);
        }}
      >
        Add tag
      </button>
      {open ? (
        <div className="tag-add">
          <label>
            Tag
            <select
              value={creating ? "new" : ""}
              onChange={(event) => {
                const value = event.target.value;
                if (value === "new") {
                  setCreating(true);
                  return;
                }
                setCreating(false);
                const form = assignForm.current;
                const field = form?.elements.namedItem("tagId");
                if (!value || !form || !(field instanceof HTMLInputElement)) return;
                field.value = value;
                form.requestSubmit();
              }}
            >
              <option value="">Choose a tag</option>
              {available.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
              <option value="new">New tag</option>
            </select>
          </label>
          <form ref={assignForm} action={publicPath("/api/school/tags")} method="post" hidden>
            <input type="hidden" name="intent" value="assign" />
            <input type="hidden" name="userId" value={userId} />
            <input type="hidden" name="email" value={email} />
            <input type="hidden" name="tagId" value="" />
          </form>
          {creating ? (
            <form action={publicPath("/api/school/tags")} method="post" className="tag-new">
              <input type="hidden" name="intent" value="create" />
              <input type="hidden" name="userId" value={userId} />
              <input type="hidden" name="email" value={email} />
              <input name="name" aria-label="New tag" maxLength={40} required />
              <button type="submit">Add</button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
