# Tasks: AI Powered Grading

**Input**: Design documents from `/specs/011-ai-powered-grading/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/grading.md, quickstart.md

**Tests**: Not requested. Validation is the browser guide in quickstart.md.

**Organization**: Tasks are grouped by user story. The sheet checker, the visit store, and the PDF call are foundational. The page then reads a mark scheme, marks one script, and reviews the passes.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Web app: `apps/web/src/`
- Browser provider call: `packages/client-ai/src/openai.ts`
- School key call: `apps/egress/src/index.ts`
- Paths match [plan.md](./plan.md). This tool is not added to `packagedWorkflows`.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm the existing app can hold the grading tool without a new package

- [x] T001 Confirm `apps/web/src/lib/`, `apps/web/src/app/tools/`, `packages/client-ai/src/openai.ts`, and `apps/egress/src/index.ts` are the homes in [plan.md](./plan.md), and that no document package is added to `package.json`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The sheet rules, the hidden wording, the tool id, the PDF call, and the on-device visit. No story starts without them.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T002 [P] Implement the sheet checker in `apps/web/src/lib/grading-sheet.ts` per [data-model.md](./data-model.md): a blank item has `question` of 1 to 200 characters, `max_score` a finite number greater than 0 and at most 1000, `score` `null`, and `justification` `""`; a kept pass has the same label, maximum, order, and `sub_questions`, with `score` a finite number from 0 through `max_score` and `justification` 1 to 2000 characters after trim; only the fields `question`, `max_score`, `score`, `justification`, and optional `sub_questions` are allowed; the tree is at most 200 items and at most 8 levels deep; a missing or empty `questions` array is not a sheet
- [x] T003 [P] Put the teacher sentences and the hidden reading and marking wording in `apps/web/src/lib/grading-copy.ts`, using the sentences in [contracts/grading.md](./contracts/grading.md), and export them for the page and the school route without rendering the hidden wording
- [x] T004 [P] Add `ai-grading` to `classroomTools` in `apps/web/src/lib/tools.ts` with the name "AI Powered Grading" and href `/tools/ai-grading`, and do not add it to `packagedWorkflows` in `apps/web/src/lib/tool-steps.ts`
- [x] T005 [P] Add the personal PDF call in `packages/client-ai/src/openai.ts` that uploads the PDF bytes to a code-interpreter container, names them `mark-scheme.pdf` and `student-work.pdf`, requires `fileGeneration`, and returns the reply with only its ends trimmed: do not collapse internal whitespace and do not slice at 12,000 characters the way `readOpenAiFiles` does; a reply longer than 100,000 characters fails
- [x] T006 [P] Add `POST /grade` in `apps/egress/src/index.ts` with the same container upload and the same uncut reply rule as T005, and do not reuse `/read`
- [x] T007 Store one visit per signed-in user in IndexedDB database `teatime-grading` from `apps/web/src/lib/grading-visit.ts`, with sessionStorage key `teatime-grading-open`: a refresh restores the mark scheme, blank sheet, student PDF, pass count, kept passes, and choices, and does not resume a run; navigating away deletes the record; a stored user id that is not the signed-in teacher is deleted on load; closing the tab drops the marker so the next load deletes the orphan

**Checkpoint**: A sheet can be checked and a visit can be stored. Nothing marks a script yet.

---

## Phase 3: User Story 1 - Read the mark scheme once (Priority: P1) 🎯 MVP

**Goal**: One reading of a mark-scheme PDF produces a blank sheet the teacher can see, and a refresh does not read it again.

**Independent Test**: Add a mark scheme with question 1 and parts a and b. The maxima appear, awarded marks stay empty, and the page says the mark scheme has been read. Refresh shows the same list without a second reading. A file that is not a PDF is refused.

### Implementation for User Story 1

- [x] T008 [US1] Open the tool from `apps/web/src/app/tools/ai-grading/page.tsx` the way `apps/web/src/app/tools/report-card/page.tsx` does: sign-in, salts, `visibleClassroomTools`, and the sentence "Your school has not connected this tool to your account." when the tool is absent
- [x] T009 [US1] Read one mark-scheme PDF from `apps/web/src/app/tools/ai-grading/grading-form.tsx` on a personal key: refuse a non-PDF with "That file needs to be a PDF.", an empty file with "That file is empty.", and a data URL longer than 8 million characters with "That file is too large to keep."; show "Reading the mark scheme."; keep the reply only when T002 accepts it as a blank sheet; show each question and part with its maximum and an empty awarded mark, plus "The mark scheme has been read. You can mark a student's work."; a reading that is not a blank sheet shows "The mark scheme could not be read." and is not kept
- [x] T010 [US1] Save that mark scheme and blank sheet through `apps/web/src/lib/grading-visit.ts` and restore them in `apps/web/src/app/tools/ai-grading/grading-form.tsx` on refresh without calling the provider again

**Checkpoint**: A personal-key teacher can see a locked blank sheet. Student marking is not required yet.

---

## Phase 4: User Story 2 - Mark one student's work over several passes (Priority: P1)

**Goal**: The teacher picks 1 to 5 passes, adds one student PDF, and each pass is a fresh fill of the same blank sheet.

**Independent Test**: With a ready sheet, leave the count at 3, add one student PDF, and start. Three passes run one after another. Stopping after the first kept pass leaves that pass and does not start the next.

### Implementation for User Story 2

- [x] T011 [US2] In `apps/web/src/app/tools/ai-grading/grading-form.tsx`, start `passCount` at 3 and allow a whole number from 1 to 5 before a run; accept one student PDF with the same PDF and size refusals as T009; changing the count during a run does not change that run; starting again replaces the current student's passes
- [x] T012 [US2] Run that many personal-key passes one after another from `apps/web/src/app/tools/ai-grading/grading-form.tsx`, each with the mark scheme, the student PDF, and the blank sheet only; show "Marking pass 2 of 3."; keep a reply only when T002 accepts it as a filled copy of the locked sheet; write each kept pass to the visit before the next pass starts
- [x] T013 [US2] Stop the remaining passes from `apps/web/src/app/tools/ai-grading/grading-form.tsx`, keep passes already stored, show "Marking stopped.", and do not describe the stop as a failed pass

**Checkpoint**: One student script can be marked more than once on a personal key.

---

## Phase 5: User Story 3 - See which marks stayed the same (Priority: P1)

**Goal**: The review compares awarded numbers, not justifications, and the teacher can read every kept reason.

**Independent Test**: Two kept passes that share a number show that question as the same even when the justifications differ. A part whose numbers differ shows each pass's number. `7` and `7.0` count as the same.

### Implementation for User Story 3

- [x] T014 [US3] Compare kept passes by path in `apps/web/src/lib/grading-sheet.ts`: sameness is numeric equality of `score` only, so `7` and `7.0` agree; a question and each of its parts are compared separately; an unkept reply is not a pass
- [x] T015 [US3] Show that comparison in `apps/web/src/app/tools/ai-grading/grading-form.tsx`, list each kept pass's number where they differ, and open each kept pass's justification; name the model only through the existing quiet info control in `apps/web/src/components/model-info.tsx`

**Checkpoint**: A finished personal-key run can be reviewed. Export is not required yet.

---

## Phase 6: User Story 4 - The papers stay for this visit only (Priority: P1)

**Goal**: Either key can read and mark, the school key stays on egress, and leaving the tool drops the visit.

**Independent Test**: A personal reading does not send the PDF or the sheet to Teatime. A school reading uses the same page and returns reply text only. Leaving the tool, signing out, or opening the tool as another teacher shows none of the first teacher's files. A Grok key is not switched.

### Implementation for User Story 4

- [x] T016 [P] [US4] Implement `POST /api/org/tools/grade` in `apps/web/src/app/api/org/tools/grade/route.ts` per [contracts/grading.md](./contracts/grading.md): `phase` `read` sends only the mark-scheme PDF; `phase` `mark` requires both PDFs and a blank sheet from T002; reject `apiKey`, `password`, `vaultSecret`, `schoolKey`, `prompt`, `messages`, `instructions`, `steps`, `workflow`, and `output` with "That request could not be sent."; return 403 "Your school has not connected this tool to your account." when `toolReach` is not school; return 409 `{ "increase": true, "level": "high" }` before any provider call when a stronger level is required; return 200 `{ "model", "text", "inputTokens", "outputTokens" }` with `text` ends trimmed and not repaired; return 502 "The mark scheme could not be read." or "That pass could not be used." when the call fails or the reply is empty or longer than 100,000 characters
- [x] T017 [US4] Call that route from `apps/web/src/app/tools/ai-grading/grading-form.tsx` when the selected key is the school key, once to read and once per pass, and keep the personal call from T005 when the key is personal; do not send the hidden wording from the browser on a school run
- [x] T018 [P] [US4] Accept `toolId` `ai-grading` in `apps/web/src/app/api/org/tools/usage/route.ts` and reject `markScheme`, `studentWork`, `sheet`, `passes`, `answers`, and `schema` as well as the fields that route already rejects; post counts only after each personal call from `apps/web/src/app/tools/ai-grading/grading-form.tsx`; write one `usage_events` row on the school route for a 200 or a 502, with `toolId` `ai-grading` and no papers or marks, and write nothing for a 400 or a 409
- [x] T019 [US4] Clear the visit when the teacher leaves `/tools/ai-grading`, and from a client control used by the sign-out forms in `apps/web/src/app/layout.tsx` before `logOut` in `apps/web/src/app/actions.ts` runs; `apps/web/src/lib/grading-visit.ts` still deletes a record whose user id does not match the signed-in teacher
- [x] T020 [US4] Follow the file power-level rule in `apps/web/src/app/tools/ai-grading/grading-form.tsx` and `apps/web/src/app/tools/ai-grading/page.tsx`: step down quietly, ask "It looks like you're asking to use an attached file, but this is not available at the selected power level. Should we increase the level?" before a stronger level, leave the saved level unchanged on No, say "Pictures and files need an OpenAI key." for a Grok key without switching keys, and limit a `personalOnly` tool to personal keys the way the report card does

**Checkpoint**: Both keys mark on the same page, and the visit does not outlive the teacher who started it.

---

## Phase 7: User Story 5 - Download the marks that were chosen (Priority: P2)

**Goal**: Agreed marks are already selected. Differing marks wait for a choice. The download is one real Word document.

**Independent Test**: A differing part blocks download until the teacher picks one kept pass. The document contains that mark and its justification, and the total does not add a parent on top of its parts.

### Implementation for User Story 5

- [x] T021 [P] [US5] Build a real `.docx` on the device in `apps/web/src/lib/grading-docx.ts` from the selected tree: every label, maximum, selected mark, and selected justification, then the total; download name `ai-powered-grading.docx`; no provider call and no new package
- [x] T022 [US5] Select marks in `apps/web/src/app/tools/ai-grading/grading-form.tsx`: an agreed path, or the only kept pass, uses that score and the earliest kept pass's justification; a differing path uses the pass the teacher picks; the total adds `score` and `max_score` only for items whose `sub_questions` are missing or empty; do not show one final total before every path has a choice; keep the download disabled and show "Choose a mark for each question that differed." until then

**Checkpoint**: A reviewed run can be downloaded without another model call.

---

## Phase 8: User Story 6 - Mark another student, or read a new mark scheme (Priority: P2)

**Goal**: A new script keeps the sheet and drops the old passes. A new mark scheme asks first and then requires a new reading.

**Independent Test**: Replacing the student PDF clears that student's passes and leaves the question list. Cancelling a mark-scheme replacement leaves the sheet and passes. Confirming it blocks marking until a new reading succeeds.

### Implementation for User Story 6

- [x] T023 [US6] In `apps/web/src/app/tools/ai-grading/grading-form.tsx`, replacing the student PDF clears that student's passes and choices before any new pass and keeps the blank sheet; choosing a different mark scheme asks "Replace the mark scheme? The questions and any marks will be cleared."; cancelling leaves the visit unchanged; confirming clears the sheet and passes and does not mark until T009 keeps a new blank sheet

**Checkpoint**: One sheet can mark a second script, and a new mark scheme cannot inherit the old one.

---

## Phase 9: User Story 7 - A failed pass stays out of the review (Priority: P2)

**Goal**: An unusable reply is one plain sentence. Later passes still run. A provider failure is the only school-key failure that moves the streak.

**Independent Test**: The second of three replies is a paragraph. The first and third can still be kept, the second says "That pass could not be used.", and a run with no kept pass offers no document. A school 502 moves the streak by one. A 200 the page does not keep does not.

### Implementation for User Story 7

- [x] T024 [US7] In `apps/web/src/app/tools/ai-grading/grading-form.tsx`, show "That pass could not be used." for a reply T002 rejects, continue the remaining passes, and when none are kept show "The work could not be marked." with no review and no document
- [x] T025 [US7] In `apps/web/src/app/api/org/tools/grade/route.ts`, move the school failure streak by one on a 502 only; a 200 whose text the page does not keep, a 400, a 409, and a stop do not move it
- [x] T026 [US7] On refresh during a run, restore only passes already written by `apps/web/src/lib/grading-visit.ts` in `apps/web/src/app/tools/ai-grading/grading-form.tsx`, do not continue the remaining passes, and let the teacher review those passes with the T014 rules

**Checkpoint**: A bad reply cannot look like a mark, and it cannot erase the passes that were kept.

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: Confirm this tool stays inside its page

- [x] T027 Walk [quickstart.md](./quickstart.md) against the page, the grade route, and the usage route
- [x] T028 Confirm `apps/web/src/app/api/org/tools/run/route.ts`, the report card, Work Feedback, Exam Builder, and chat are unchanged, and that `apps/web/src/app/tools/ai-grading/grading-form.tsx` does not render the hidden wording or the raw sheet as the way the teacher reads the paper

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies
- **Foundational (Phase 2)**: Depends on Setup. Blocks every user story
- **User stories (Phase 3+)**: Depend on Foundational. Later stories use the page the earlier stories add
- **Polish**: After the stories that are in scope

### User Story Dependencies

- **User Story 1 (P1)**: After Foundational. No other story. MVP
- **User Story 2 (P1)**: After User Story 1, because the passes fill the locked sheet
- **User Story 3 (P1)**: After User Story 2, because the review compares kept passes
- **User Story 4 (P1)**: After User Story 1. The school route can be built beside User Story 2, then the form switches key in T017
- **User Story 5 (P2)**: After User Story 3, because the document uses the comparison
- **User Story 6 (P2)**: After User Story 2. It clears the passes that story stores
- **User Story 7 (P2)**: After User Story 2 and the school route in User Story 4

### Within Each User Story

- Sheet checks exist before a reply is kept
- The personal PDF call and egress `/grade` exist before the page calls them
- The visit store exists before refresh or leaving is tested
- A story is independently checkable at its checkpoint

### Parallel Opportunities

- T002, T003, T004, T005, and T006 touch different files and can run together
- T007 follows T002 because the visit stores a sheet
- T016 and T018 touch different routes and can run together
- T021 can be written while the school route is in progress, as long as Foundational is done

---

## Parallel Example: Foundational

```text
T002 apps/web/src/lib/grading-sheet.ts
T003 apps/web/src/lib/grading-copy.ts
T004 apps/web/src/lib/tools.ts
T005 packages/client-ai/src/openai.ts
T006 apps/egress/src/index.ts
```

T007 starts after T002. The page starts after this phase.

---

## Parallel Example: User Story 4

```text
T016 apps/web/src/app/api/org/tools/grade/route.ts
T018 apps/web/src/app/api/org/tools/usage/route.ts
```

T017 waits until T016 exists. T019 and T020 can follow the personal page from User Story 1 without waiting for each other.

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 and Phase 2
2. Complete Phase 3
3. Stop and check the independent test: one mark scheme, a visible blank sheet, a refresh with no second reading

### Incremental Delivery

1. Setup and Foundational
2. User Story 1: the mark scheme is read once
3. User Story 2: one script, several fresh passes
4. User Story 3: agreement and justifications
5. User Story 4: school key, usage counts, and a visit that ends
6. User Story 5: the Word document
7. User Stories 6 and 7: the next script, and a pass that cannot be kept

### Parallel Team Strategy

1. One pass through Setup and Foundational
2. After that, one person can take the personal page (Stories 1 to 3) while another takes the school route and the usage route (Story 4)
3. The document builder (T021) can proceed once the sheet types exist

---

## Notes

- [P] tasks use different files and do not wait on an unfinished task in the same phase
- [US1] through [US7] match the seven stories in spec.md, in that order
- Each story is checkable at its checkpoint
- Commit after each task or logical group
- The quickstart is the validation. This feature does not add a test runner
