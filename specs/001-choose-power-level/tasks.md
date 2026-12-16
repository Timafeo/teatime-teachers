---

description: "Task list for Choose Power Level"
---

# Tasks: Choose Power Level

**Input**: Design documents from `/specs/001-choose-power-level/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Not requested. Validate in the browser with quickstart.md.

**Organization**: Tasks are grouped by user story so each story can be implemented and checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (for example US1, US2, US3)
- Setup, Foundational, and Polish tasks have no story label

## Path Conventions

- Shared provider logic: `packages/client-ai/src/`
- Teacher UI: `apps/web/src/`
- This feature adds no table, no test runner, and no admin job

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Stay inside the existing app and client library

- [X] T001 Confirm the feature stays in `packages/client-ai/src/` and `apps/web/src/` as listed in `specs/001-choose-power-level/plan.md`, and leave the developer probe `apps/web/src/app/try/try-prompt.tsx` unchanged

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Level math and the fixed routing decision that later stories call

**⚠️ CRITICAL**: No user story work starts until this phase is complete

- [X] T002 [P] Add `minimumLevel` and `levelCovering` in `packages/client-ai/src/power-level.ts`. `chooseModel(ids, selected, capability)` returns the preferred model at `selected` with that capability, or at the strongest weaker level that has it. It returns an empty result when none do. It never returns a model from a stronger level. The weakest level that covers a set of blocked parts is the strongest of those parts' individual minimum levels. A part that no level can do has no minimum. Yes is unavailable when any blocked part has no minimum
- [X] T003 [P] Add a non-streaming Chat Completions call in `packages/client-ai/src/openai.ts` that sends `stream: false` and `response_format` set to the strict schema in `specs/001-choose-power-level/contracts/orchestrator-decision.schema.json`, using the browser-held API key and returning the raw assistant text or a failure. Do not log the key
- [X] T004 [P] Add `parseOrchestratorDecision` in `packages/client-ai/src/orchestrate.ts`. `understood: false` means the message is a written reply and the decision is not retried. An empty `parts` array is unclear even when `understood` is true. Duplicate kinds keep the first instruction. An instruction is trimmed. A blank instruction is a broken decision. A value that is not JSON, misses a required field, or uses a kind outside `reply`, `picture`, and `file` is a broken decision
- [X] T005 Export `minimumLevel`, `levelCovering`, the structured completion, and `parseOrchestratorDecision` from `packages/client-ai/src/index.ts`

**Checkpoint**: Level coverage and a parsed routing decision are available to the UI

---

## Phase 3: User Story 1 - Choose a power level (Priority: P1) 🎯 MVP

**Goal**: A teacher sees Extreme, High, Medium, and Low, and never sees a model name in the choices

**Independent Test**: Open a tool that has never been set, confirm the only choices are the four levels and Medium is selected, then switch to High and complete a request that High can do

### Implementation for User Story 1

- [X] T006 [P] [US1] Keep exactly four choices labeled Extreme, High, Medium, and Low in `apps/web/src/components/power-level.tsx`, with no model name in the control
- [X] T007 [P] [US1] Keep the power picker on the chat thread and keep model names out of the choices in `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`. A tool the teacher has never set starts on Medium
- [X] T008 [P] [US1] Keep the power picker on the comment form and keep model names out of the choices in `apps/web/src/app/tools/report-card/comment-form.tsx`. A tool the teacher has never set starts on Medium
- [X] T009 [P] [US1] Keep the power picker on the new-chatbot form in `apps/web/src/app/chat/chat-home.tsx`. Resolve the stored chatbot model with `chooseModel` for text generation and do not show that model name

**Checkpoint**: User Story 1 works on chat and the report-card form without the router

---

## Phase 4: User Story 4 - One chat message covers every part (Priority: P1)

**Goal**: One Send asks a Low-level model which parts the message needs, then produces every part

**Independent Test**: Send "make a picture of a cat" and get a picture from Send. Send a request for a written reply and a document and get both. Send a request for a picture and a file and get both. The report-card form still writes a comment only

### Implementation for User Story 4

- [X] T010 [US4] Replace the picture and file buttons with one Send action in `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`. After Send, call the Low text model from T003, parse with T004, and retry a broken decision up to 3 attempts. The teacher is not told about those attempts. After the third failure, produce a written reply at the saved chat level. An unclear decision produces a written reply on the first attempt and is not retried
- [X] T011 [US4] Run the decided parts in order from `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`. A reply, a picture, and a file from separate calls are separate assistant messages. A file message may also contain the short note from that same call. Save each assistant message through the existing messages route with the model that produced it. Pass that model to `apps/web/src/components/model-info.tsx`. Do not store or display the routing call. A provider error on one allowed part stays on that part, and later parts still run
- [X] T012 [US4] Keep the report-card form a written comment in `apps/web/src/app/tools/report-card/comment-form.tsx`. It must not call the orchestrator

**Checkpoint**: One chat send can return a reply, a picture, a file, or any combination, and the report-card form is unchanged in kind

---

## Phase 5: User Story 5 - Ask before using a stronger level (Priority: P1)

**Goal**: A part that needs a stronger level waits for the teacher's consent before anything is generated

**Independent Test**: With chat on a level that cannot make a picture and a stronger level that can, send "make a picture of a cat". The dialog appears before any picture. No leaves the level unchanged and produces nothing. A mixed message offers "No, but continue request without those parts". Yes moves the selector to the weakest level that can do the blocked parts and then produces them

### Implementation for User Story 5

- [X] T013 [US5] Create the dialog in `apps/web/src/components/power-increase-dialog.tsx` to match `specs/001-choose-power-level/contracts/power-increase-dialog.md`. The body is "It looks like you're requesting [kind of work], but this is not available at the selected power level. Should we increase the level?" Kind phrases are "image generation", "file generation", and "a written reply", joined with "and" in that order. Choices are Yes, No, and, only when at least one part can already be done, "No, but continue request without those parts". Dismiss is No. The dialog does not name a model or the destination level
- [X] T014 [US5] Open that dialog from `apps/web/src/app/chat/[conversationId]/chat-thread.tsx` after the parts are known and before any part call. Disable the power picker and Send from the start of the request until it finishes or the teacher chooses No. Yes sets the saved chat level through `choose` in `apps/web/src/lib/use-power-level.ts` to the weakest level that can do every blocked part, then runs every requested part at that level. No leaves the saved level unchanged and produces nothing. The third choice leaves the saved level unchanged and produces only the parts that can already be done. When no power level can do a blocked part, do not offer Yes. If nothing can be done, stop in plain language without naming a model
- [X] T015 [US5] Use the same dialog for a written comment in `apps/web/src/app/tools/report-card/comment-form.tsx` with Yes and No only. Yes updates that tool's saved level. No leaves it unchanged and produces no comment

**Checkpoint**: A stronger level is used only after Yes, and the saved level changes only then

---

## Phase 6: User Story 2 - Each tool remembers its level (Priority: P2)

**Goal**: Chat and the report-card form keep separate levels across later visits in this browser

**Independent Test**: Set the report-card form to Low and chat to High, leave both, open them again, and confirm each still shows its own level

### Implementation for User Story 2

- [X] T016 [US2] Keep one stored level per teacher per tool in `apps/web/src/lib/use-power-level.ts`. The storage key is `teatime-power:${userId}:${toolId}`. A missing or invalid stored value resolves to `medium`. Changing one tool must not change the other. Yes in the dialog must persist through `choose`

**Checkpoint**: Chat and the report-card form remember different levels after a reload

---

## Phase 7: User Story 3 - A lower level fills in quietly (Priority: P3)

**Goal**: A part steps down to the strongest weaker level that can do it, with no substitution message and no change to the saved level

**Independent Test**: Set a tool to Medium, ask for work Medium cannot do and Low can, and confirm the work completes with no substitution message while the tool still shows Medium

### Implementation for User Story 3

- [X] T017 [US3] Keep the quiet step-down inside `chooseModel` in `packages/client-ai/src/power-level.ts`. In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx` and `apps/web/src/app/tools/report-card/comment-form.tsx`, do not add a message that a different level was used. If High cannot do the work and both Medium and Low can, the request uses Medium

**Checkpoint**: A step-down completes the part and leaves the picker where the teacher set it

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Guards and the browser pass across the stories

- [X] T018 Confirm `apps/web/src/lib/chat-input.ts` and `apps/web/src/lib/auth-request.ts` still reject a body that contains `apiKey`, `password`, or `vaultSecret`, and that the new routing call does not post the key to the Teatime server
- [X] T019 [P] Confirm `apps/web/src/components/model-info.tsx` stays the only place a model name appears, that it renders nothing when `model` is null, and that hover or focus reveals "Made with {model}"
- [X] T020 Run the browser checks in `specs/001-choose-power-level/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies
- **Foundational (Phase 2)**: Depends on Setup and blocks every user story
- **User Stories (Phase 3+)**: Depend on Foundational. Deliver in the order below
- **Polish (Phase 8)**: Depends on the user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Starts after Foundational. No dependency on other stories
- **User Story 4 (P1)**: Starts after Foundational. Uses the picker from User Story 1 but does not require User Story 5
- **User Story 5 (P1)**: Chat consent starts after User Story 4 because the dialog runs on the decided parts. The report-card dialog needs Foundational `levelCovering` and does not need the router
- **User Story 2 (P2)**: Starts after Foundational. The Yes path also needs User Story 5
- **User Story 3 (P3)**: Starts after Foundational. Check it again after User Story 4 and User Story 5 so those edits do not add a substitution message

### Within Each User Story

- Shared helpers in Phase 2 come before UI work
- The dialog component (T013) comes before the chat and report-card wiring (T014, T015)
- T014 and T015 are different files and can proceed together once T013 is done
- A story is checked on its own before the next priority

### Parallel Opportunities

- T002, T003, and T004 touch different files and can run together
- T006, T007, T008, and T009 touch different files and can run together
- T014 and T015 can run together after T013
- T019 can run beside T018

---

## Parallel Example: Foundational helpers

```bash
# Different files, start together after T001:
Task: "Add minimumLevel and levelCovering in packages/client-ai/src/power-level.ts"
Task: "Add the non-streaming structured completion in packages/client-ai/src/openai.ts"
Task: "Add parseOrchestratorDecision in packages/client-ai/src/orchestrate.ts"
```

## Parallel Example: User Story 1

```bash
# Different screens, start together after Phase 2:
Task: "Keep the four choices in apps/web/src/components/power-level.tsx"
Task: "Keep the picker on apps/web/src/app/chat/[conversationId]/chat-thread.tsx"
Task: "Keep the picker on apps/web/src/app/tools/report-card/comment-form.tsx"
Task: "Keep the picker on apps/web/src/app/chat/chat-home.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: The four levels are the only model choices, and an unset tool shows Medium

### Incremental Delivery

1. Setup and Foundational are first
2. User Story 1 confirms the picker. This is already the current screen
3. User Story 4 adds one Send and the routing decision
4. User Story 5 adds the consent dialog before any stronger level is used
5. User Story 2 confirms the two tools remember different levels, including a Yes change
6. User Story 3 confirms a step-down stays quiet
7. Polish runs the quickstart in the browser

### Parallel Team Strategy

1. One pass completes Setup and then T002, T003, and T004 together
2. After T005, one person can confirm User Story 1 while another starts the dialog component
3. Chat routing (T010, T011, T014) stays on one person because it is the same file
4. The report-card dialog (T015) can proceed beside the chat dialog wiring after T013

---

## Notes

- [P] tasks use different files and do not depend on an unfinished task
- [US1] through [US5] map to the stories in `specs/001-choose-power-level/spec.md`
- The picker, browser storage, quiet step-down, and info control already exist. Those tasks mean keep that behavior and fix it if a later edit breaks it
- Do not add the scheduled admin re-sorter, a new Postgres table, or a server-side copy of the routing decision
- Commit only when the project owner asks
