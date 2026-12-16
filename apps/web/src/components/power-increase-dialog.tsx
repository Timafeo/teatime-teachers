"use client";

import { useEffect } from "react";
import type { PartKind } from "@teatime/client-ai";

export type IncreaseChoice = "yes" | "no" | "continue";

const phrase: Record<PartKind, string> = {
  picture: "image generation",
  file: "file generation",
  reply: "a written reply",
};

const order: PartKind[] = ["picture", "file", "reply"];

function kindOfWork(kinds: PartKind[]) {
  const names = order.filter((kind) => kinds.includes(kind)).map((kind) => phrase[kind]);
  return names.join(" and ");
}

export function PowerIncreaseDialog({
  kinds,
  offerIncrease,
  offerContinue,
  onChoose,
  question,
}: {
  kinds: PartKind[];
  offerIncrease: boolean;
  offerContinue: boolean;
  onChoose: (choice: IncreaseChoice) => void;
  question?: string;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onChoose("no");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onChoose]);

  const work = kindOfWork(kinds);
  const body =
    question ??
    (offerIncrease
      ? `It looks like you're requesting ${work}, but this is not available at the selected power level. Should we increase the level?`
      : `It looks like you're requesting ${work}, but this is not available at any power level.`);

  return (
    <div className="modal-backdrop" onClick={() => onChoose("no")}>
      <div
        aria-labelledby="power-increase-title"
        aria-modal="true"
        className="modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <h2 id="power-increase-title">Power level</h2>
        <p>{body}</p>
        <div className="row-actions">
          {offerIncrease ? (
            <button autoFocus type="button" onClick={() => onChoose("yes")}>
              Yes
            </button>
          ) : null}
          <button autoFocus={!offerIncrease} className="quiet" type="button" onClick={() => onChoose("no")}>
            No
          </button>
          {offerContinue ? (
            <button className="quiet" type="button" onClick={() => onChoose("continue")}>
              No, but continue request without those parts
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
