"use client";

import { useMemo, useState } from "react";
import { ClassroomWriter, Field } from "../../../components/classroom-writer";
import type { ClassroomFormProps } from "../../../components/classroom-gate";
import { ealWorkflow } from "../../../lib/tool-steps";

export function EalForm(props: ClassroomFormProps) {
  const [level, setLevel] = useState("");
  const [text, setText] = useState("");
  const [kept, setKept] = useState<boolean[]>([]);
  const words = useMemo(() => text.split(" ").filter((word) => word.length > 0), [text]);
  const chosen = words.filter((word, index) => kept[index]).map((word) => word.trim());

  function onText(next: string) {
    setText(next);
    setKept([]);
  }

  return (
    <ClassroomWriter
      {...props}
      toolId="eal-adjuster"
      workflow={ealWorkflow}
      answers={{ level, text, keep: chosen.join(", ") }}
      steps={[
        {
          id: "text",
          label: "Text",
          content: (
            <>
              <Field caption="Target Lexile Level">
                <input value={level} onChange={(event) => setLevel(event.target.value)} />
              </Field>
              <Field caption="Text to Modify" required>
                <textarea value={text} onChange={(event) => onText(event.target.value)} rows={8} data-needed="" />
              </Field>
            </>
          ),
        },
        {
          id: "vocab",
          label: "Vocab",
          content: (
            <div className="tool-field">
              <span className="tool-caption">
                Select vocabulary words to keep <span className="tool-optional">optional</span>
              </span>
              {words.length === 0 ? (
                <p>Add the text on the first page, then choose words to keep.</p>
              ) : (
                <span className="word-picks">
                  {words.map((word, index) => (
                    <button
                      key={`${word}-${index}`}
                      type="button"
                      className={kept[index] ? "word-pick is-kept" : "word-pick"}
                      onClick={() => setKept((current) => words.map((_, place) => (place === index ? !current[place] : Boolean(current[place]))))}
                    >
                      {word}
                    </button>
                  ))}
                </span>
              )}
            </div>
          ),
        },
      ]}
    />
  );
}
