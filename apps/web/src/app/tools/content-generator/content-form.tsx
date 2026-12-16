"use client";

import { useState } from "react";
import { ClassroomWriter, Field } from "../../../components/classroom-writer";
import type { ClassroomFormProps } from "../../../components/classroom-gate";
import { gradeLabel, gradeLevels } from "../../../lib/grade-levels";
import { contentWorkflow } from "../../../lib/tool-steps";

export function ContentForm(props: ClassroomFormProps) {
  const [grade, setGrade] = useState("7th-grade");
  const [kind, setKind] = useState("");
  const [length, setLength] = useState("");
  const [topic, setTopic] = useState("");
  const [extra, setExtra] = useState("");

  return (
    <ClassroomWriter
      {...props}
      toolId="content-generator"
      workflow={contentWorkflow}
      answers={{ grade: gradeLabel(grade), kind, length, topic, extra }}
      steps={[
        {
          id: "content",
          label: "Content",
          content: (
            <>
              <Field caption="Grade Level" required>
                <select value={grade} onChange={(event) => setGrade(event.target.value)}>
                  {gradeLevels.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field caption="Content Type" required>
                <input value={kind} onChange={(event) => setKind(event.target.value)} placeholder="Essay, story, article, poem, etc." data-needed="" />
              </Field>
              <Field caption="Length" required>
                <input value={length} onChange={(event) => setLength(event.target.value)} placeholder="One page, two paragraphs, one stanza, etc." data-needed="" />
              </Field>
              <Field caption="Topic, Exact Material Content" required>
                <textarea value={topic} onChange={(event) => setTopic(event.target.value)} rows={6} data-needed="" />
              </Field>
              <Field caption="Additional Requirements">
                <textarea value={extra} onChange={(event) => setExtra(event.target.value)} rows={4} />
              </Field>
            </>
          ),
        },
      ]}
    />
  );
}
