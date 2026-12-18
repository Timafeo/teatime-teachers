"use client";

import { logOut } from "../app/actions";
import { clearGradingVisit } from "../lib/grading-visit";

export function SignOutButton() {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void clearGradingVisit().finally(() => {
          void logOut();
        });
      }}
    >
      <button type="submit">Sign out</button>
    </form>
  );
}
