# Tasks: Run Tool Steps

**Input**: Design documents from `/specs/009-run-tool-steps/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/tool-steps.md, quickstart.md

**Tests**: Not requested. Validation is the browser guide in quickstart.md.

**Organization**: Tasks are grouped by user story. The shared walker is foundational, and every later tool uses it.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

**Purpose**: Confirm the existing app can hold the shared step list

- [x] T001 Confirm `apps/web/src/lib/` is the home for the step list and that `.gitignore` already ignores `node_modules/`, `.next/`, `dist/`, `build/`, and `.env*`

## Phase 2: Foundational

**Purpose**: The sequence walker every tool runs. No tool story starts without it.

- [x] T002 Define the step sequence, answer checks (each value at most 8,000 characters and the whole map at most 12,000), named earlier replies, skip notices, reply choices, an eight-call stop, and a downward power ceiling in `apps/web/src/lib/tool-steps.ts`
- [x] T003 Implement the shared walker in `apps/web/src/lib/tool-steps.ts` so a personal host and a school host follow the same sequence
- [x] T004 Add the progress trail component in `apps/web/src/components/tool-trail.tsx` and the trail styles in `apps/web/src/app/globals.css`
- [x] T005 Teach `apps/web/src/lib/org-stream.ts` to surface progress events and leave provider deltas unchanged

**Checkpoint**: A tool can describe a sequence. Nothing calls a model yet.

## Phase 3: User Story 1 - A personal key runs the path on the device (Priority: P1)

**Goal**: A personal key walks the report card on the device, including the course decision and the reply choice.

**Independent Test**: Submit the report card with course material and without it. One family comment appears, the private reply does not, and no request to Teatime sits between the writing calls.

- [x] T006 [US1] Put the report card sequence in `apps/web/src/lib/tool-steps.ts`: required name, at least one of the two note fields, skip notice when `curriculum` is empty, private `relate` step, and `choice: course` or `choice: notes`
- [x] T007 [US1] Run that sequence from the browser in `apps/web/src/lib/execute-workflow.ts` using `streamOpenAiChat`, with no Teatime request between steps
- [x] T008 [US1] Submit report-card answers from `apps/web/src/app/tools/report-card/comment-form.tsx` and show the trail and the family comment only

## Phase 4: User Story 2 - A school key runs the same path once (Priority: P1)

**Goal**: One school submission rebuilds the official sequence and refuses replacement wording.

**Independent Test**: One `POST /api/org/tools/run` returns the family comment. A body that includes `prompt` is refused and does not change the failure streak.

- [x] T009 [US2] Run the official sequence on the school key in `apps/web/src/lib/run-tool-steps.ts` and `apps/web/src/app/api/org/tools/run/route.ts`, streaming progress ids and only the visible reply
- [x] T010 [US2] Refuse `prompt`, `messages`, `instructions`, `steps`, `apiKey`, `password`, `vaultSecret`, and `schoolKey` in that route, and move the school failure streak by at most one for the submission
- [x] T011 [US2] Point the report card school submit in `apps/web/src/app/tools/report-card/comment-form.tsx` at `/api/org/tools/run` with answers only

## Phase 5: User Story 3 - The teacher can see which step is underway (Priority: P1)

**Goal**: Finished notices stay visible while the next step is still running, including a skip notice.

**Independent Test**: During a course-backed report card, the course notice is finished while the comment notice is underway. An empty course field shows the skip notice.

- [x] T012 [US3] Update the trail from personal callbacks and from school progress events in `apps/web/src/lib/execute-workflow.ts` and `apps/web/src/components/tool-trail.tsx`

## Phase 6: User Story 4 - One-step tools use the same path (Priority: P2)

**Goal**: EAL Adjuster, Assessment Generator, Content Generator, and a custom tool are one visible step on the same walker.

**Independent Test**: Each form still asks the same questions and returns one result from one submission on either key.

- [x] T013 [P] [US4] Add the one-step sequences for EAL Adjuster, Assessment Generator, and Content Generator in `apps/web/src/lib/tool-steps.ts`
- [x] T014 [US4] Submit those sequences from `apps/web/src/components/classroom-writer.tsx`, `apps/web/src/app/tools/eal-adjuster/eal-form.tsx`, `apps/web/src/app/tools/assessment-generator/assessment-form.tsx`, and `apps/web/src/app/tools/content-generator/content-form.tsx`
- [x] T015 [US4] Build a one-step sequence from the saved custom-tool instruction in `apps/web/src/lib/tool-steps.ts` and run it from `apps/web/src/app/tools/mine/[toolId]/tool-runner.tsx`
- [x] T016 [US4] Load the saved custom tool on the school side in `apps/web/src/app/api/tools/mine/run/route.ts` and refuse a client message list

## Phase 7: User Story 5 - A reply can choose the next step (Priority: P2)

**Goal**: The report card private step chooses exactly one family-comment step.

**Independent Test**: `choice: course` does not also run the notes-only comment, and a missing choice stops the run.

- [x] T017 [US5] Keep the closed choice inside the walker in `apps/web/src/lib/tool-steps.ts`, drop the routing line before it is stored or shown, and stop on a missing choice, a step outside the tool, or a step that already ran

## Phase 8: User Story 6 - A failed step does not pretend to finish (Priority: P2)

**Goal**: A failed step is not marked finished, later steps do not run, and a school failure counts once.

**Independent Test**: A provider failure shows one plain message and moves the streak by one. A refused body does not.

- [x] T018 [US6] Record one usage row per provider call, with no step wording or reply, from `apps/web/src/app/api/org/tools/usage/route.ts` for a personal run and from the school runners for a school run
- [x] T019 [US6] Leave a failed notice unfinished and skip the following steps in `apps/web/src/lib/tool-steps.ts`

## Phase 9: Polish

- [x] T020 Confirm chat still uses `apps/web/src/app/api/org/complete/route.ts` and that classroom tools no longer post a client-built prompt there

## Dependencies & Execution Order

- Setup, then the walker, then personal report card, then the school route, then the one-step tools.
- User Story 3 uses the trail from Stories 1 and 2.
- User Story 5 is the reply choice already required by the report card sequence.
- User Story 6 records the calls those stories make.

## Parallel Example: User Story 4

The three one-step sequences can be written together. The forms that submit them follow the shared classroom writer.

## Implementation Strategy

The report card on a personal key is the first usable slice. The school route and the one-step tools follow on the same walker so a future tool adds a sequence and a form, not a new caller.
