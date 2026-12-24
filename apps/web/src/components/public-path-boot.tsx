"use client";

import { useEffect } from "react";
import { publicPath } from "../lib/public-path";

function prefixUrl(input: RequestInfo | URL) {
  if (typeof input === "string") return publicPath(input);
  if (input instanceof URL) {
    if (input.origin === window.location.origin) {
      return new URL(publicPath(`${input.pathname}${input.search}${input.hash}`), input.origin);
    }
    return input;
  }
  if (input.url.startsWith("/") || input.url.startsWith(window.location.origin)) {
    const url = new URL(input.url, window.location.origin);
    return new Request(publicPath(`${url.pathname}${url.search}${url.hash}`), input);
  }
  return input;
}

function prefixForms(event: Event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  const action = form.getAttribute("action");
  if (action) form.setAttribute("action", publicPath(action));
}

export function PublicPathBoot() {
  useEffect(() => {
    const originalFetch = window.fetch.bind(window);
    try {
      window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => originalFetch(prefixUrl(input), init)) as typeof window.fetch;
    } catch {
      // Some browsers keep fetch read-only. Call sites already prefix their own paths.
    }
    document.addEventListener("submit", prefixForms, true);

    return () => {
      window.fetch = originalFetch;
      document.removeEventListener("submit", prefixForms, true);
    };
  }, []);

  return null;
}
