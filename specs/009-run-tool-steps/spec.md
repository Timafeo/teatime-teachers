# Feature Specification: Run Tool Steps

**Feature Branch**: `009-run-tool-steps`

**Created**: 2026-11-30

**Status**: Draft

**Input**: User description: "Package each tool's steps with the tool page so a personal key can run every step on the teacher's device. When the teacher uses a school key, the device sends the filled form once, and the school side runs the same steps from its own copy. Every tool uses that step list, including tools that stay a single step. The list follows the old workflow shape: checks, progress notices, a decision on the teacher's answers, and writing steps whose requests can include any earlier reply by name. A reply may also pick the next step from a closed set. A skipped step shows its own notice. A step may cap the teacher's power level downward, and it cannot go stronger. The old evaluate-student-work workflow is context for that shape, not a tool to build now."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A personal key runs the path on the device (Priority: P1)

A teacher opens a classroom tool and fills the form. The steps for that tool are already on the device when the page is open. With their own key, Submit follows the path on the device. A later step can use the reply from an earlier step. The device does not contact Teatime between steps. The teacher sees the visible result. A reply that exists only to feed a later step stays unread.

The report card is the first tool with more than one step. When the teacher supplied course material, a private step relates the strengths and the improvements to that material, and the family comment is written from that reply and the original notes. When the teacher left the course material empty, that private step is not run, and the family comment is written from the notes alone.

**Why this priority**: This is the quality the original report card had, without the wait of sending every step back through Teatime.

**Independent Test**: On a personal key, submit the report card once with course material and once without it. Confirm one family comment each time, the private reply is never on the page, and no request to Teatime happens between steps.

**Acceptance Scenarios**:

1. **Given** a teacher is using their own key, **When** they open a classroom tool, **Then** the device already has that tool's steps before they submit.
2. **Given** the report card includes course material and the teacher uses their own key, **When** they submit, **Then** the private step runs and the family comment is written from that reply and the original notes.
3. **Given** the report card has no course material, **When** the teacher submits, **Then** the private step does not run, a notice says that course check was skipped, and the family comment is written from the notes alone.
4. **Given** a private step has produced a reply, **When** the family comment is shown, **Then** the private reply is not on the page, not in the result, and not kept after the teacher leaves.
5. **Given** a personal-key run follows more than one step, **When** those steps run, **Then** the device does not contact Teatime between them.
6. **Given** the tool form is on screen before Submit, **When** the teacher reads it, **Then** the hidden wording of the steps is not shown.

---

### User Story 2 - A school key runs the same path once (Priority: P1)

A teacher who has chosen the school key fills the same form and submits once. The device sends the answers, the tool, and the chosen power level. The school side follows the same path with the school key and returns the visible result. The teacher waits once. The school key never reaches the device. The device does not send the step wording, and a submission that tries to replace that wording is refused. The school side uses the official steps for a packaged tool, and the saved steps for a custom tool.

**Why this priority**: The school key cannot run on the device. Running the official steps on the school side keeps the key safe and stops a changed page from spending the school key on other wording.

**Independent Test**: On a school key, submit the report card once with course material. Confirm one family comment comes back, the private reply is not shown, the progress notices update during that single wait, and a submission that includes its own step wording is refused.

**Acceptance Scenarios**:

1. **Given** the teacher has chosen the school key, **When** they submit a tool, **Then** the device sends the answers once and the visible result comes back from that one submission.
2. **Given** a school-key report card with course material, **When** the result arrives, **Then** it is a family comment produced by the same path as the personal-key tool, and the private reply is not included.
3. **Given** a school-key report card with no course material, **When** the teacher submits, **Then** the private step does not run and the skip notice still appears.
4. **Given** a school-key submission includes wording that is meant to replace the tool's steps, **When** the school side receives it, **Then** it refuses the submission and does not run that wording.
5. **Given** a school-key run, **When** any step runs, **Then** the school key stays on the school side.
6. **Given** the school has not allowed the tool for that teacher, **When** they submit, **Then** no writing step runs.

---

### User Story 3 - The teacher can see which step is underway (Priority: P1)

A progress notice is its own line in the step list. It can introduce the run, describe the step that is about to start, say that a step was skipped, or say that the run finished. The notice is not the hidden wording. While a run is underway, the page shows the notices that have already been reached and the notice for what is happening now. When the first writing step has finished and the next one is still going, both are visible: the first as finished, the second as underway. A skipped step shows its skip notice and is not marked as a finished writing step. A one-step tool has one notice, so the wait still says what is happening.

**Why this priority**: A multi-step tool would otherwise look stuck between the first reply and the result the teacher actually wants.

**Independent Test**: Submit a report card that includes course material. Before the family comment arrives, confirm the course notice shows as finished and the comment notice shows as underway. Submit one with no course material and confirm only the comment notice appears.

**Acceptance Scenarios**:

1. **Given** a step is running, **When** the teacher looks at the result page, **Then** they see that step's notice as underway.
2. **Given** an earlier step has finished and a later step is running, **When** the teacher looks, **Then** the earlier notice is shown as finished and the current notice is shown as underway.
3. **Given** a path skipped a step, **When** the run is underway or finished, **Then** the teacher sees that step's skip notice, and the step is not shown as a finished writing step.
4. **Given** a one-step tool is running, **When** the teacher looks, **Then** they see that tool's single notice.
5. **Given** the visible result has arrived, **When** the teacher reads the page, **Then** the notices may remain as a short trail, and they still do not reveal the hidden wording or a private reply.
6. **Given** a school-key run, **When** a step finishes and the next begins, **Then** the notices update during that same submission.

---

### User Story 4 - One-step tools use the same path (Priority: P2)

EAL Adjuster, Assessment Generator, Content Generator, and an existing custom tool each stay a single visible step. The teacher still fills the form, submits once, and reads one result. Those tools travel the same path as a multi-step tool, so a later extra step or a later choice of path does not need a new way of running.

**Why this priority**: A separate path for one-step tools would drift from the report card and would leave the school key accepting a free-written request.

**Independent Test**: Submit each one-step tool on a personal key and on a school key. Confirm one result, one notice, no private text, and no change to the questions the teacher fills.

**Acceptance Scenarios**:

1. **Given** EAL Adjuster, Assessment Generator, or Content Generator, **When** the teacher submits, **Then** they receive one result for the answers they typed, as they do today.
2. **Given** a custom tool with one saved instruction, **When** the owner opens it, **Then** the device has that instruction, and a personal key runs it on the device.
3. **Given** a custom tool and a school key, **When** the teacher submits, **Then** the school side runs the saved instruction for that tool, not wording sent from the device.

---

### User Story 5 - A reply can choose the next step (Priority: P2)

A step list can do three things. It can always continue to a named next step. It can choose the next step from the teacher's answers before any writing call. It can choose the next step from a closed set of choices in a reply. Only the chosen step runs. A choice cannot name a step outside that tool, and it cannot send the run back to a step that already ran.

The report card uses both kinds of choice. Empty course material skips the private step. When the private step does run, its reply chooses one of two family-comment steps from a closed set: one that uses the course connection, and one that writes from the teacher's notes because the course note did not connect. The teacher still sees one family comment, plus the notices for the path that actually ran.

**Why this priority**: The runner has to be able to branch before the next tool needs it. The report card is the real tool that proves both choices.

**Independent Test**: Submit the report card with course material that clearly matches the notes, and once with a course note that does not belong to those notes. Confirm a different comment step runs in each case, the other comment step does not run, and the teacher still sees one comment and no private reply.

**Acceptance Scenarios**:

1. **Given** a step names a next step from the teacher's answers, **When** the run reaches that choice, **Then** only the matching step runs.
2. **Given** a reply must choose from a closed set, **When** the reply names one of those steps, **Then** that step runs and the other steps in the set do not.
3. **Given** a reply's choice is missing or names something outside the set, **When** the run reaches it, **Then** the run stops with one plain message and does not invent a next step.
4. **Given** a choice would return to a step that already ran, **When** the run reaches it, **Then** the run stops with one plain message.
5. **Given** either report-card comment step runs, **When** the result is shown, **Then** it is one family comment and the private reply is not shown.

---

### User Story 6 - A failed step does not pretend to finish (Priority: P2)

If a step fails, no later step runs. The teacher does not see a private reply in place of the result. The notice for the failed step is not shown as finished, and the next notice does not start. The teacher sees one plain message. For a school key, that failed request counts as one failure.

**Why this priority**: A path can fail in the middle. The teacher needs one clear outcome, and the progress trail must not claim a step succeeded.

**Independent Test**: Cause the family-comment step to fail after the course step succeeded. Confirm no family comment is shown, the course notice stays finished, the comment notice is not finished, the private reply stays hidden, and a school failure count moves by one.

**Acceptance Scenarios**:

1. **Given** a step fails, **When** the run stops, **Then** no later step runs and the teacher sees one plain message.
2. **Given** a later step fails after an earlier step succeeded, **When** the run stops, **Then** the earlier notice stays finished, the failed notice is not finished, and the private reply is not shown.
3. **Given** a school-key run fails during any writing step, **When** the failure is recorded, **Then** it is recorded once for that submission.
4. **Given** the teacher declines a request to use a stronger power level, **When** they decline, **Then** no writing step runs and no notice is shown as finished.

---

### Edge Cases

- The teacher leaves a required answer empty. No writing step runs, and the form shows which answer is missing.
- The teacher changes from their own key to the school key before submitting. The school path is used for that submission.
- The teacher changes from the school key to their own key before submitting. The device runs the steps, and the school side is not asked to write.
- A custom tool is edited after the teacher opened it. A school-key submission uses the saved steps at the time the submission arrives.
- The notes are long. The device still sends the school-key form once, and a personal-key run still stays on the device between steps.
- The chosen power level has no model that can write, and neither does any weaker level. The teacher is asked once, before any step, whether to use a stronger level. Declining runs nothing. Accepting uses that stronger level for every step on the path that runs.
- The chosen level can write, including by using a weaker level that still has the capability. Every step on the path uses that choice, and the product does not announce a quieter model.
- A step does not climb to a stronger level on its own. A step that the path skipped is not billed.
- The visible result still names the model that wrote it through the quiet info control.
- The private reply, the step wording, and the progress notices are not stored in usage. Usage records each writing step that was actually called.
- Closing or leaving the page drops the private reply, the notices, and the unsaved result.
- A personal key is never included in a school submission. A school key is never sent to the device.
- A path cannot run more than eight writing steps. Reaching that stop shows one plain message.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Each packaged classroom tool MUST have its steps available on the device when its page is open.
- **FR-002**: A custom tool's saved steps MUST be available on the device when that tool is open.
- **FR-003**: A step MUST say whether its reply is shown to the teacher or kept private for a later step.
- **FR-004**: A writing step MUST be able to include the teacher's answers and any earlier reply by name. An earlier reply that did not run MUST be left blank, and the later step MUST still run.
- **FR-005**: The step list MUST be a sequence. It MUST be able to check the answers before any writing call, show a progress notice, take a nested sequence when an answer is present, and then continue with the rest of the sequence. A writing step MUST also be able to pick its next step from a closed set of choices carried in its reply.
- **FR-006**: Only the chosen next step MUST run. A step that is not on the chosen path MUST NOT run. A skipped step MUST show its skip notice and MUST NOT be shown as a finished writing step.
- **FR-007**: A choice MUST NOT name a step outside the tool, and MUST NOT return to a step that already ran. A missing or unknown choice MUST stop the run with one plain message.
- **FR-008**: With the teacher's own key, the device MUST follow the path without contacting Teatime between steps.
- **FR-009**: With a school key, the device MUST send the tool, the answers, and the power level once, and the school side MUST follow the path and return the visible result.
- **FR-010**: The school side MUST run the official steps for a packaged tool and the saved steps for a custom tool. It MUST refuse a submission that supplies replacement wording.
- **FR-011**: The teacher's own key MUST NOT be sent to Teatime. The school key MUST NOT be sent to the device.
- **FR-012**: The report card MUST skip its private step when no course material was given, show a skip notice, and write the family comment from the notes. When course material was given, the private step MUST run and MUST choose between a comment that uses the course connection and a comment that uses the teacher's notes only. Both choices MUST produce one family comment.
- **FR-013**: EAL Adjuster, Assessment Generator, Content Generator, and a custom tool that has one instruction MUST remain a single visible step. Their questions MUST stay as they are.
- **FR-014**: A progress notice MUST be a short line the teacher can read. It MUST be able to stand on its own, including a skip notice and a finished notice. It MUST NOT be the hidden wording and MUST NOT include a private reply.
- **FR-015**: While a run is underway, the page MUST show the notices already reached and the notice for what is happening now. A school-key run MUST update those notices during the same submission.
- **FR-016**: The hidden wording of a step MUST NOT appear on the tool form or in the progress notices.
- **FR-017**: A private reply MUST NOT be shown, copied as the result, or kept after the teacher leaves the page.
- **FR-018**: The teacher MUST choose one power level for the run. A writing step MAY name a ceiling at or below that level, and the call MUST use the quieter of the two. No step may use a stronger level than the teacher chose unless the teacher has agreed, once, for the whole run. The quieter choice MUST NOT be announced.
- **FR-019**: If the teacher does not agree to a stronger level, no writing step runs.
- **FR-020**: If any step fails, later steps MUST NOT run, the failed notice MUST NOT be shown as finished, the teacher MUST see one plain message, and a private reply MUST NOT be shown in place of the result.
- **FR-021**: A failed school-key submission MUST count as one failure, whether the first step or a later step failed. A refusal of replacement wording, a missing answer, a skipped step, or a declined stronger level MUST NOT count as a failure of the school key.
- **FR-022**: Usage MUST record each writing step that called the model. Usage MUST NOT store step wording, notices, teacher answers, private replies, or the visible result.
- **FR-023**: The visible result MUST name the model that wrote it only through the existing quiet info control.
- **FR-024**: A teacher who is not allowed to use the tool MUST NOT be able to run it on either key.
- **FR-025**: A run MUST stop after eight writing steps with one plain message, so a path cannot continue without limit.

### Key Entities

- **Tool steps**: The sequence for one tool. A check confirms the answers. A progress notice is a line the teacher can read. A decision takes a nested sequence when an answer is present, then the outer sequence continues. A writing step has hidden role wording, a request that can name answers and earlier replies, a mark for whether its reply is shown, an optional ceiling at or below the teacher's power level, and an optional closed choice for the next step.
- **Path**: The steps actually chosen for one submission. Other steps in the tool stay unused.
- **Tool answers**: What the teacher typed in the form for one submission.
- **Private reply**: The text of a step the teacher does not see. It exists only long enough for a later step to use it, or for that step to name its next step.
- **Step notice**: The short line that tells the teacher a step has finished or is underway.
- **Visible result**: The reply the teacher reads. For the report card, this is the family comment.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A teacher using their own key can submit the report card once and receive one family comment, with the private reply nowhere on the page.
- **SC-002**: During a personal-key run of two or more steps, the number of contacts with Teatime between the start of the first step and the end of the last step is zero.
- **SC-003**: A teacher using a school key can submit the report card once and receive one family comment from that single submission.
- **SC-004**: A school-key submission that replaces the tool's steps is refused in every tested case, and no writing step runs for it.
- **SC-005**: In a review of the report card, EAL Adjuster, Assessment Generator, Content Generator, and a custom tool form, the hidden step wording appears on none of them.
- **SC-006**: While a report card with course material is still writing the family comment, testers can see the course notice marked finished and the comment notice marked underway.
- **SC-007**: A report card with no course material makes one writing call, shows a skip notice for the course check, and a report card whose private step chooses the notes-only comment does not also make the course-comment call.
- **SC-008**: After a failed later step, testers see one plain message, the failed notice is not marked finished, no family comment is presented as finished, and no private reply is shown.
- **SC-009**: EAL Adjuster, Assessment Generator, and Content Generator still return one result from one submission on both a personal key and a school key.
- **SC-010**: A school-key failure during a multi-step run increases that school's failure count by one, and a declined stronger level, a skipped step, or a refused replacement does not increase it.

## Assumptions

- Every current classroom tool and every custom tool is expressed as a step list. A list of one step is the normal case and remains a valid tool.
- The step list follows the old workflow shape. Checks come before any writing call. Progress notices are their own lines, including a line that says a step was skipped and a line that says the run finished. A decision on the teacher's answers wraps a nested sequence, and the sequence after that decision still runs. A writing step has hidden role wording and a separate request. The request may name the original answers and any earlier reply. A reply that never ran is blank inside that request. A reply may also pick the next step from a closed set.
- The report card is the tool that uses a nested decision, a skip notice, and a choice from a reply. EAL Adjuster, Assessment Generator, Content Generator, and current custom tools stay one visible writing step. Their questions and the kind of result they produce stay as they are now.
- A writing step may name a ceiling. The call uses the quieter of that ceiling and the level the teacher chose. It does not climb above the teacher without the one-time question the product already asks.
- The old evaluate-student-work list is a reference for this shape. On the grading page, the rubric, the student work, and any teacher notes were gathered before the list ran. A personal key ran that list on the device. A school key ran the same list on the school side. This feature does not add that grading tool, does not read a grading page, and does not port the extension.
- A custom tool is not packed into every page in advance. Its steps are on the device because the teacher opened that tool. Its notice is a single plain line that the result is being written.
- The same steps are what a personal key runs and what a school key runs. The school side keeps its own copy and does not take the copy from the device.
- A reply may choose a next step only from the closed set that step already names. The old site's workflow language is not copied.
- The progress notice is a short plain sentence stored with the step. It is safe to show. The hidden wording and the private reply are not.
- Chat, spoken mode, pictures, and file choice are unchanged.
- A tool form does not gain spoken filling in this feature.
- Tool results remain unsaved unless the teacher explicitly saves them. This feature does not add that save.
- The teacher still chooses a power level on the tool, and the form still asks for the account password only when the device does not already have the unlock.
