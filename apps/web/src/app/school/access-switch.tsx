"use client";

import { useState } from "react";

export function AccessSwitch({ blocked }: { blocked: boolean }) {
  const [isBlocked, setBlocked] = useState(blocked);
  return (
    <label className={`access-switch${isBlocked ? " is-blocked" : ""}`}>
      <input
        type="checkbox"
        name="access"
        value="block"
        role="switch"
        checked={isBlocked}
        aria-checked={isBlocked}
        aria-label={isBlocked ? "Block" : "Allow"}
        onChange={(event) => setBlocked(event.target.checked)}
      />
      <span className="access-track" aria-hidden="true">
        <span className="access-word">{isBlocked ? "Block" : "Allow"}</span>
        <span className="access-knob" />
      </span>
    </label>
  );
}
