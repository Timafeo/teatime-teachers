"use client";

import { useState } from "react";
import { ClassroomWriter, Field } from "../../../components/classroom-writer";
import type { ClassroomFormProps } from "../../../components/classroom-gate";
import { gradeLabel, gradeLevels } from "../../../lib/grade-levels";
import { assessmentWorkflow } from "../../../lib/tool-steps";

const counts = ["5", "10", "15", "20", "25", "30"];

export function AssessmentForm(props: ClassroomFormProps) {
  const [grade, setGrade] = useState("7th-grade");
  const [count, setCount] = useState("5");
  const [content, setContent] = useState("");

  return (
    <ClassroomWriter
      {...props}
      toolId="assessment-generator"
      workflow={assessmentWorkflow}
      answers={{ grade: gradeLabel(grade), count, content }}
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
              <Field caption="Number of Questions" required>
                <select value={count} onChange={(event) => setCount(event.target.value)}>
                  {counts.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </Field>
              <Field caption="Content" required>
                <textarea value={content} onChange={(event) => setContent(event.target.value)} rows={8} data-needed="" />
              </Field>
            </>
          ),
        },
      ]}
    />
  );
}
