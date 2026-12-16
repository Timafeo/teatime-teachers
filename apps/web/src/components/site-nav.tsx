"use client";

import { useState, type ReactNode } from "react";

export function SiteNav({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={open ? "site-nav is-open" : "site-nav"}>
      <button
        className="nav-toggle"
        type="button"
        aria-expanded={open}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((value) => !value)}
      >
        <span />
        <span />
        <span />
      </button>
      <nav className="nav-links" onClick={() => setOpen(false)}>
        {children}
      </nav>
    </div>
  );
}
