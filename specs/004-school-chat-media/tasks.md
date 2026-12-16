---

description: "Task list for School Chat Pictures and Files"
---

# Tasks: School Chat Pictures and Files

**Input**: Design documents from `/specs/004-school-chat-media/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/org-chat.md, quickstart.md

**Tests**: Not requested. Validate in the browser with quickstart.md.

**Organization**: Tasks are grouped by user story so each story can be implemented and checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (for example US1, US2, US3)
- Setup, Foundational, and Polish tasks have no story label

## Path Conventions

- Teacher chat and school routes: `apps/web/src/`
- School key calls: `apps/egress/src/index.ts`
- No new SQL file. Message parts and `usage_events` already exist.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Stay inside the existing web app and egress worker

- [X] T001 Confirm this feature adds no SQL file and stays in `apps/web` and `apps/egress` as listed in `specs/004-school-chat-media/plan.md`. Do not add a classroom tool, billing, or a model re-sorter.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared school-key guard, model ids, and the part decision. Every story needs these.

**⚠️ CRITICAL**: No user story work starts until this phase is complete

- [X] T002 Add `apps/web/src/lib/school-media.ts` with the guards in `specs/004-school-chat-media/data-model.md`. Require a signed-in teacher. Reject a body that contains `apiKey`, `password`, `vaultSecret`, or `schoolKey`. Accept provider `openai` only when `openai:school` is one of that teacher's key choices and the sealed school connection exists. Accept level `extreme`, `high`, `medium`, or `low` only. Return ciphertext and nonce to the caller and never return or log the raw key. Cap `prompt`, `brief`, `instruction`, and `context` at 12,000 characters.
- [X] T003 [P] Add `POST /api/org/models` in `apps/web/src/app/api/org/models/route.ts` per `specs/004-school-chat-media/contracts/org-chat.md`. Request `{ "provider": "openai" }`. Response `200` is `{ "ids": ["..."] }` with no key. If egress `/models` fails, increment `organizations.org_key_fail_streak` by 1 and return `502` "The organizational key could not complete that request."
- [X] T004 [P] Add `POST /api/org/chat/decide` in `apps/web/src/app/api/org/chat/decide/route.ts`. Request `{ "provider": "openai", "prompt": "...", "brief": "..." }`, each at most 12,000 characters. Call egress `/complete` with a low text model and the existing orchestrator schema from `@teatime/client-ai`. Parse with `parseOrchestratorDecision`. An unclear decision (`understood: false` or empty parts) returns a single reply part whose instruction is the teacher's prompt. A broken decision is tried up to 3 times total, then returns that same written reply. A broken decision never returns a picture or a file. Response `200` is `{ "parts": [{ "kind": "reply" | "picture" | "file", "instruction": "..." }] }`. Do not store the decision. Do not change the streak. Provider `grok` returns `400` and does not change the streak.

**Checkpoint**: A school OpenAI chat can learn which parts a message asked for. No picture or file is generated yet.

---

## Phase 3: User Story 1 - A school chat can make a picture (Priority: P1) 🎯 MVP

**Goal**: One ordinary send on the school OpenAI key returns a picture that is still there after refresh, and the key is never shown.

**Independent Test**: Select OpenAI for North Test School, send "Draw a simple picture of a frog on a lily pad.", confirm a picture appears, refresh, and confirm the key is absent from the page, the conversation, and any error.

### Implementation for User Story 1

- [X] T005 [US1] Add egress `POST /image` in `apps/egress/src/index.ts`. Open the sealed key in memory, request one PNG at 1024 by 1024 pixels from the model the web server already chose, and return the data URL and model. Remove any `sk-` text from errors. Return `502` `{ "ok": false }` with no key. Do not log the key. Do not change the streak.
- [X] T006 [US1] Add `POST /api/org/chat/image` in `apps/web/src/app/api/org/chat/image/route.ts` per `specs/004-school-chat-media/contracts/org-chat.md`. Choose an image model at the posted level or the strongest weaker level that can make a picture. Do not choose a stronger level. If none can, return `400` "That request is not available at the selected power level." and do not change the streak. Success returns `{ "model", "dataUrl" }` with a `data:image/png;base64,` URL. A data URL longer than 8 million characters, or a provider failure, returns `502` "The picture could not be made." and increments `organizations.org_key_fail_streak` by 1. A success sets that streak to 0. Write one `usage_events` row with tool `chat`, provider `openai`, the model, token counts only when the provider reports them, and status `completed` or `failed`. The row has no request text, picture, or key.
- [X] T007 [US1] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, when the active key is school OpenAI, send the teacher's message through `/api/org/chat/decide`. When the only part is a picture, call `/api/org/chat/image` and save the returned data URL as an image part with the returned model, the same way a personal picture is saved. There is no separate picture button. Reopening the conversation shows that part.

**Checkpoint**: A picture-only school OpenAI send works. A file is not produced yet.

---

## Phase 4: User Story 2 - A school chat can make a real file (Priority: P1)

**Goal**: A school OpenAI chat returns a downloadable document, spreadsheet, or slides file, not the chat text renamed as a document.

**Independent Test**: Send "Write a one-page warm-up about frogs and put it in a document." Download the file, open it as a document, and confirm it is still downloadable after refresh.

### Implementation for User Story 2

- [X] T008 [US2] Add egress `POST /file` in `apps/egress/src/index.ts`. Open the sealed key in memory and use the code interpreter to create the real file. A Word document is a `.docx`, a spreadsheet an `.xlsx`, and slides a `.pptx`. Return at most two files, each with filename, media type, and data URL, plus one short note. Reject a data URL longer than 8 million characters or a file over about 5.5 MB. Do not return chat text as the file. Remove any `sk-` text from errors. Return `502` `{ "ok": false }` with no key. Do not log the key or the file bytes. Do not change the streak.
- [X] T009 [US2] Add `POST /api/org/chat/file` in `apps/web/src/app/api/org/chat/file/route.ts`. Choose a file model at the posted level or the strongest weaker level that can make a file. Do not choose a stronger level. Optional `files` carries only files already in the conversation, matching the personal chat. If none can, return `400` "That request is not available at the selected power level." and do not change the streak. Success returns `{ "model", "note", "files" }` with at most two files. Provider failure or an oversized file returns `502` "The file could not be made." and increments the streak by 1. Success sets the streak to 0. Write one `usage_events` row with the same limits as the picture route in T006.
- [X] T010 [US2] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, when the school OpenAI decision's only part is a file, call `/api/org/chat/file` and save the short note plus at most two file parts with filename and media type, the same way a personal file is saved. The model on that message is the returned model.

**Checkpoint**: A file-only school OpenAI send works. A picture-only send from Phase 3 still works.

---

## Phase 5: User Story 3 - One message can still mix parts (Priority: P1)

**Goal**: One school OpenAI message can return a written reply, a picture, a file, or any combination, and the written words can appear before the other parts finish.

**Independent Test**: Send "Write two sentences about frogs, draw a frog, and put the sentences in a document." Confirm all three parts appear and the sentences can show first. Send "Draw a frog" and confirm no extra document appears.

### Implementation for User Story 3

- [X] T011 [US3] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, run each decided part in order. A reply calls the existing `POST /api/org/complete` stream with that part's instruction only, so written words can paint before a picture or file finishes. A picture calls `/api/org/chat/image`. A file calls `/api/org/chat/file`. Do not add a part the decision did not include.
- [X] T012 [US3] In `apps/web/src/app/api/org/complete/route.ts`, stop refusing a prompt because it contains picture or file words. Accept `countStreak: false` and, when that flag is set, do not change `organizations.org_key_fail_streak`. A text-only school send omits the flag and keeps today's behavior: a provider failure increments the streak by 1, and a stream that shows text sets it to 0.

**Checkpoint**: A mixed school OpenAI send returns every requested part and no extra part.

---

## Phase 6: User Story 4 - Power and the quiet model note stay the same (Priority: P2)

**Goal**: School picture and file parts use the saved chat level, step down quietly, and ask the existing consent question before a stronger level.

**Independent Test**: Set chat to a level that cannot make a picture while a stronger level can. Confirm the existing question names no model. No leaves the level unchanged and adds no picture. Yes adds the picture and moves the saved level only as far as needed. A quieter level that can do the work completes with no substitution message.

### Implementation for User Story 4

- [X] T013 [US4] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, load school OpenAI model ids from `POST /api/org/models` and apply `chooseModel` before each school part. Use the saved level when a model at that level has the capability. When only a weaker level has it, use that level for the one part, show no substitution message, and leave the saved level unchanged. When a part needs a stronger level, show the existing `PowerIncreaseDialog` with no model name and no destination level. Yes saves the weakest level that covers every blocked part, then runs the whole request. No, dismiss, and Escape leave the saved level unchanged and produce none of the blocked parts. When some parts already fit, the continue-without choice runs only those parts.
- [X] T014 [US4] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, keep the model returned by the picture, file, and written routes on the assistant message so the existing info control names it only on hover or focus. The server routes in `apps/web/src/app/api/org/chat/image/route.ts` and `apps/web/src/app/api/org/chat/file/route.ts` still refuse a posted level that cannot do the part, without stepping up and without changing the streak.

**Checkpoint**: Consent and the quiet model name match a personal chat. The server does not raise the level by itself.

---

## Phase 7: User Story 5 - A key that cannot do the work says so (Priority: P2)

**Goal**: School Grok refuses a picture or file in plain language. Personal OpenAI chat, the report-card tool, and My Tools stay as they are.

**Independent Test**: With school Grok selected, ask for a picture and confirm the sentence "Pictures and files need an OpenAI key.", no generated result, and no streak change. With a personal OpenAI key, confirm a picture still comes from the browser path.

### Implementation for User Story 5

- [X] T015 [P] [US5] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, when the selected provider is not `openai` and the message asks for a picture or a file, stop before any school or personal provider call and show "Pictures and files need an OpenAI key." Do not switch to another key. Do not change the streak.
- [X] T016 [P] [US5] Do not call `/api/org/chat/image` or `/api/org/chat/file` from `apps/web/src/app/tools/report-card/comment-form.tsx` or `apps/web/src/app/tools/mine/[toolId]/tool-runner.tsx`. Those tools stay written-only. Personal OpenAI chat in `chat-thread.tsx` keeps calling the provider from the browser.

**Checkpoint**: Grok cannot make a picture or a file. The report-card tool and My Tools do not gain one.

---

## Phase 8: User Story 6 - A real school attempt counts toward the failure flag (Priority: P2)

**Goal**: Three failed school picture or file sends in a row show "The organizational key is failing." One later success clears it. A refusal or a declined consent does not count.

**Independent Test**: Cause two failed school picture sends and confirm the flag is absent. Cause a third and confirm the flag appears without the key. Complete one school picture and confirm the flag clears.

### Implementation for User Story 6

- [X] T017 [US6] Add `POST /api/org/chat/streak` in `apps/web/src/app/api/org/chat/streak/route.ts`. Request `{ "failed": true | false }` with no prompt, picture, or file. `failed: true` increments `organizations.org_key_fail_streak` by 1. `failed: false` sets it to 0. A teacher who cannot use the school key receives `400` and the streak is unchanged.
- [X] T018 [US6] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, a mixed school OpenAI send passes `countStreak: false` to `/api/org/complete`, `/api/org/chat/image`, and `/api/org/chat/file`, then posts one outcome to `/api/org/chat/streak`. Any visible provider failure in that send posts `failed: true` even if an earlier part succeeded. A send whose visible provider calls all succeed posts `failed: false`. A picture-only, file-only, or text-only send keeps the per-route streak behavior. A Grok refusal and a declined power increase do not call the streak route. In `apps/web/src/app/api/org/chat/image/route.ts` and `apps/web/src/app/api/org/chat/file/route.ts`, honor `countStreak: false` by not changing the streak.

**Checkpoint**: The school page shows the existing flag after three failed sends and clears it after one success, without showing the key.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Confirm the stories together against the quickstart

- [X] T019 Run the browser checks in `specs/004-school-chat-media/quickstart.md`. Confirm no response, page, or log shows the school key. Leave the failure flag cleared and sign back in as `max@teatime.test`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies.
- **Foundational (Phase 2)**: Depends on Setup. Blocks every user story.
- **User Stories (Phase 3+)**: Depend on Foundational. US2 can follow US1. US3 depends on US1 and US2. US4 depends on US1 and is completed for files after US2. US5 and US6 depend on the school send path from US3.
- **Polish (Phase 9)**: Depends on the stories being complete.

### User Story Dependencies

- **User Story 1 (P1)**: Starts after Foundational. No dependency on another story.
- **User Story 2 (P1)**: Starts after Foundational. Uses the same chat send path as US1, so it follows US1 in `chat-thread.tsx`.
- **User Story 3 (P1)**: Starts after US1 and US2, because a mixed message needs both part routes.
- **User Story 4 (P2)**: Starts after US1. The file half is checked again after US2.
- **User Story 5 (P2)**: Starts after Foundational. The chat-thread edit follows US3 so it does not fight the send path.
- **User Story 6 (P2)**: Starts after US3, because a mixed send is what must count as one outcome.

### Within Each User Story

- Egress operation before the web route that calls it.
- Web route before the chat page that calls it.
- No test tasks. The independent test in each phase is the check.

### Parallel Opportunities

- T003 and T004 touch different route files and can run together after T002.
- T015 and T016 touch different files and can run together.
- T005 and T008 both edit `apps/egress/src/index.ts`, so they stay sequential.
- T007, T010, T011, T013, T015, and T018 all edit `chat-thread.tsx`, so they stay in phase order.

---

## Parallel Example: Foundational

```bash
# After T002, launch the two route tasks together:
Task: "Add POST /api/org/models in apps/web/src/app/api/org/models/route.ts"
Task: "Add POST /api/org/chat/decide in apps/web/src/app/api/org/chat/decide/route.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational.
3. Complete Phase 3: User Story 1.
4. Stop and validate a school OpenAI picture in the browser.
5. Add files, mixed messages, consent, the Grok refusal, and the failure flag in that order.

### Incremental Delivery

1. Setup and Foundational produce the part decision without generating media.
2. User Story 1 produces a picture.
3. User Story 2 produces a real file.
4. User Story 3 produces a mixed message.
5. User Stories 4, 5, and 6 match the power, refusal, and failure-flag rules.

### Parallel Team Strategy

After Foundational, one person can build the picture route while another builds the file egress operation, then they meet in `chat-thread.tsx` in story order. The chat page edits do not run in parallel.

---

## Notes

- [P] tasks use different files and do not depend on an unfinished task in the same phase.
- [US1] through [US6] map to the stories in `specs/004-school-chat-media/spec.md`.
- Personal OpenAI chat stays in the browser. School calls stay in egress.
- Do not print, log, or return the school key.
