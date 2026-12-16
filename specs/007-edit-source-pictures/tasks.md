---

description: "Task list for Edit Source Pictures"
---

# Tasks: Edit Source Pictures

**Input**: Design documents from `/specs/007-edit-source-pictures/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/source-pictures.md, quickstart.md

**Tests**: Not requested. Validate in the browser with quickstart.md.

**Organization**: Tasks are grouped by user story so each story can be implemented and checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (for example US1, US2, US3)
- Setup, Foundational, and Polish tasks have no story label

## Path Conventions

- Chat page and school routes: `apps/web/src/`
- Personal picture calls: `packages/client-ai/src/`
- School key calls: `apps/egress/src/index.ts`
- No new SQL file. Image parts and `usage_events` already exist.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Stay inside the existing web app, browser client, and egress worker

- [X] T001 Confirm this feature adds no SQL file and stays in the files listed in `specs/007-edit-source-pictures/plan.md`. Do not add a classroom tool, billing, a model re-sorter, a painted mask, or a drawing control. Do not add a picture-changing result to the report card, a custom tool, the tool designer, the try page, spoken mode, or a school tool with no form.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Choose the source pictures, classify the teacher's words, and give a personal key a picture-edit call. Every story uses these.

**⚠️ CRITICAL**: No user story work starts until this phase is complete

- [X] T002 Add source-picture selection in `apps/web/src/lib/chat-context.ts` per `specs/007-edit-source-pictures/data-model.md`. A source is an existing message part with kind `image` and a `data:image/png` or `data:image/jpeg` URL no longer than 8 million characters. A document, a filename with no image bytes, and the label `Picture:` are not sources. When the latest user message has image parts, return those in attach order, at most five. When it has none, return the single latest image part in the chat, whether the teacher attached it or the assistant made it. When the words name more than one picture (`both`, `these`, `the first`, `the second`), return the latest image parts in the chat, oldest first, at most five, including pictures attached on this send. Do not change the source message.
- [X] T003 Add picture-request classification in `apps/web/src/lib/chat-context.ts`, using the helper from T002. Return `edit`, `create`, `look`, or `missing`, as defined in `specs/007-edit-source-pictures/data-model.md`. The words point at a picture when they say recreate or redraw, say this, that, or the picture, image, or photo, or ask to change, edit, or modify a picture or its background. A follow-up also points at a picture when the previous assistant message is a picture and the words do not ask for a new subject. A new subject is a request to draw, paint, sketch, or generate, or to create or make a picture of something. `edit` requires at least one source picture. `missing` is words that point at a picture when no source exists. `look` is a question (what, who, describe, how many) that does not ask to recreate or change. `create` is a new subject that does not point at a picture. A question the orchestrator called a picture is still `look`. Words that recreate or change are still `edit` or `missing` when the orchestrator called them a reply.
- [X] T004 [P] Add `editOpenAiImage` and `preferEditModel` in `packages/client-ai/src/openai.ts`, and export both from `packages/client-ai/src/index.ts`. `preferEditModel` takes the key's model ids and a power level and returns a `gpt-image` model at that level or the strongest weaker level, in this order: an id containing `sunburst`, then an id containing `gpt-image-2`, then any other `gpt-image` id that does not contain `mini`, then a mini `gpt-image` id. Do not return a DALL·E id. Do not pin `gpt-image-1`. `editOpenAiImage` calls `POST https://api.openai.com/v1/images/edits` from the browser with the personal key in the Authorization header. The form sends `model`, `prompt`, and one to five PNG or JPEG `image` files. The prompt is the teacher's words plus one line that the supplied pictures are the pictures to change and that nothing they did not ask to change should be replaced, at most 12,000 characters. Do not send a transcript, a `Picture:` label, a mask, or `input_fidelity`. Return one PNG or JPEG data URL no longer than 8 million characters. Any other result throws "The picture could not be changed." Do not call `POST /v1/images/generations` from this function. Do not change `generateOpenAiImage`.
- [X] T005 [P] In `packages/client-ai/src/orchestrate.ts`, tell the orchestrator that recreating or changing a picture already in the chat is a picture part, and that asking what a picture shows is a reply. A request to draw a new subject is a picture part and is not an edit of an attached picture. Attached files stay context. When the composer has a picture and no other words, the part stays a reply that uses that picture.

**Checkpoint**: The chat can name the source pictures and the kind of request. A personal key can edit a picture. No chat page calls the edit yet.

---

## Phase 3: User Story 1 - Recreate or change the picture in front of them (Priority: P1) 🎯 MVP

**Goal**: On a personal OpenAI key, a new chat attachment that the teacher asks to recreate or change comes back as that picture.

**Independent Test**: In a new chat, attach one picture of a known subject and say "recreate this image." Confirm the result is recognizable as that picture. In another new chat, attach a known picture and say "change the background to blue." Confirm the subject is still recognizable and the background is blue.

### Implementation for User Story 1

- [X] T006 [US1] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, when T003 returns `edit` for pictures attached on this send and the selected key is a personal OpenAI key, call `editOpenAiImage` with `preferEditModel` and those source pictures. Save a new assistant message with one image part: kind `image`, the returned data URL, an empty filename, and the model that made it so the existing quiet info control names that model. Leave the source message unchanged. On failure, show "The picture could not be changed." and do not call `generateOpenAiImage`. If `preferEditModel` finds no model at the selected level or below, show "That request is not available at the selected power level." and do not call either picture endpoint. Do not wire the school key, the power-level question, or a follow-up that has no new attachment in this task.

**Checkpoint**: A personal OpenAI chat can recreate or change a picture that was attached on that send. A failed edit does not invent a different picture.

---

## Phase 4: User Story 2 - Ask what the picture shows (Priority: P1)

**Goal**: A written question about a picture is answered from that picture, and the chat does not add a new picture.

**Independent Test**: Attach a picture that contains a detail the teacher does not type, such as a blue kettle, and ask what color the kettle is. Confirm the answer says blue, and confirm no new picture was added.

### Implementation for User Story 2

- [X] T007 [P] [US2] Add `seeOpenAiPictures` in `packages/client-ai/src/openai.ts` and export it from `packages/client-ai/src/index.ts`. The browser calls the provider chat endpoint with the personal key. The user message includes one to five source pictures as image inputs, not as text labels. Each data URL is PNG or JPEG and no longer than 8 million characters. Choose a model with `multimodalInput` at the selected power level or the strongest weaker level. Return text only. Do not save or return a picture.
- [X] T008 [US2] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, when T003 returns `look` and the selected key is a personal OpenAI key, call `seeOpenAiPictures` with the source pictures from T002. Save one assistant text part and no image part. The quiet info control names the model that saw the picture. A picture-only question does not call `readOpenAiFiles`. A send that also has a document the teacher attached keeps the existing file read. Attaching a picture and sending no other words stays a written reply that uses the picture, and it does not recreate it. If no model at the selected level or below can see pictures, do not answer and do not make a picture. Do not call the school look in this task.

**Checkpoint**: A personal OpenAI chat can answer a question about an attached picture without drawing a new one. Recreate from Phase 3 still edits.

---

## Phase 5: User Story 3 - Keep changing the same picture (Priority: P2)

**Goal**: A later change starts from the picture just produced, or from the pictures the teacher names, without attaching them again.

**Independent Test**: Recreate an attached picture, then send "make the background blue," then send "add a red hat." Confirm each result is still the same subject, the background is blue in the second result, and the red hat is present in the third.

### Implementation for User Story 3

- [X] T009 [US3] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, pass the whole chat and whether the previous assistant message is a picture into T002 and T003 on every send, including a send with no new attachment. "make the background blue" and "add a red hat" after a picture are `edit` of the single latest picture. "this picture" with a new attachment edits that attachment only. Words that name more than one picture edit the latest pictures in chronological order, at most five. Each result is a new assistant image part. Do not overwrite the source picture or an earlier changed picture.

**Checkpoint**: Three edits in a row stay the same subject. The picture the teacher attached is still on its own message.

---

## Phase 6: User Story 4 - A new picture, and either key (Priority: P2)

**Goal**: A new drawing stays a new drawing. A school OpenAI key can edit and look. A stronger power level is used only after the teacher agrees. A key that cannot work with pictures is refused in plain language.

**Independent Test**: In a chat with no picture, say "draw a cat" and confirm the result is a cat. In a chat that already has an unrelated picture, say "draw a cat" and confirm the result is a cat rather than a change of the earlier picture. Repeat one recreate with a school key. Set a power level that cannot make a picture, say no when asked, and confirm no picture was made and the level is unchanged.

### Implementation for User Story 4

- [X] T010 [US4] In `apps/egress/src/index.ts`, extend `POST /image` per `specs/007-edit-source-pictures/contracts/source-pictures.md`. When the body includes one to five PNG or JPEG data URLs, each no longer than 8 million characters, call `POST https://api.openai.com/v1/images/edits` with the opened school key, the posted model, the posted prompt, and those images. When no images are posted, keep the existing `POST /v1/images/generations` call. On the existing `/complete` and `/stream` paths, accept the same optional images and attach them to the user message as image inputs. Do not clip an image data URL to 12,000 characters. Do not choose a different model. Do not log the key or the picture bytes. Remove any `sk-` text from errors. Return a failure with no key. Do not change the streak.
- [X] T011 [P] [US4] In `apps/web/src/app/api/org/chat/image/route.ts`, accept optional `images` on the existing picture route. Require a signed-in teacher. Reject a body that contains `apiKey`, `password`, `vaultSecret`, or `schoolKey`. `provider` other than `openai` returns `400` "Pictures and files need an OpenAI key." and does not change `organizations.org_key_fail_streak`. For an edit, `images` is 1 to 5 PNG or JPEG data URLs no longer than 8 million characters, and `instruction` is the edit prompt. Do not accept `context` for an edit. Choose the model with `preferEditModel` at the posted level or below. If none can, return `400` "That request is not available at the selected power level." and do not change the streak. Do not choose a stronger model. Success returns `{ "model", "dataUrl" }`, sets the streak to 0 when `countStreak` is not false, and writes one `usage_events` row for tool `chat`, provider `openai`, the model, and status `completed`, with no picture, prompt, or reply. A provider failure, a picture that is not a PNG or JPEG data URL, or a data URL longer than 8 million characters returns `502` "The picture could not be changed." and increments the streak by 1 when `countStreak` is not false. Do not retry on the text-only picture call. When `images` is absent, keep today's text-only call and "The picture could not be made."
- [X] T012 [P] [US4] In `apps/web/src/app/api/org/complete/route.ts`, accept the same optional `images` array and forward it to egress on the existing written school path. Reject `apiKey`, `password`, `vaultSecret`, and `schoolKey`. Choose a model with `multimodalInput` at the posted level or below when images are present. Do not choose a stronger model. If none can, return `400` "That request is not available at the selected power level." and do not change the streak. The response stays the written stream and includes no new picture. The usage row and the streak follow the written school reply that already exists. The row still has no picture and no prompt.
- [X] T013 [US4] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, send a school OpenAI `edit` to `POST /api/org/chat/image` with `images` and no `context`. Send a school OpenAI `look` to `POST /api/org/complete` with those images. Do not call the personal edit and the school edit for the same send. `create` keeps `generateOpenAiImage` or the school text-only picture call, and its prompt is the picture instruction and the teacher's words without `Picture:` labels and without the transcript. "draw a cat" stays `create` even when an older picture is in the chat. `missing` shows "There is no picture to use." and makes no call. A Grok key shows "Pictures and files need an OpenAI key." and makes no picture. That refusal does not change the streak. When no model at the selected level or below can edit or see the picture, but a stronger level can, ask the question already used before a stronger level makes a picture for an edit or a new picture, and the question already used before a stronger level uses an attached file for a look. Yes saves the weakest level that has the needed model and then runs that one request. No leaves the saved level unchanged and makes no call. If no level can do it, show "That request is not available at any power level." A mixed school send still passes `countStreak: false` on each part and posts the streak once.

**Checkpoint**: A new drawing is not an edit. Personal and school OpenAI both recreate a picture. Grok refuses. The power question appears only when a stronger level is required.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Confirm the stories work together and the out-of-scope pages stayed unchanged

- [ ] T014 Run the checks in `specs/007-edit-source-pictures/quickstart.md` for a recreate, a background change, a written question, two follow-up changes, "draw a cat", a missing picture, a school key, and the power question.
- [X] T015 [P] Confirm `apps/web/src/app/tools/report-card/comment-form.tsx`, `apps/web/src/app/tools/mine/[toolId]/tool-runner.tsx`, `apps/web/src/app/tools/mine/designer.tsx`, the try page, a school tool with no form, and spoken mode do not gain a picture-changing result. A picture attached on the report card still supports the written comment only.
- [X] T016 [P] Confirm `generateOpenAiImage` in `packages/client-ai/src/openai.ts` is still the text-only picture call, and that a failed `editOpenAiImage` does not call it. Confirm `generateOpenAiFile` and egress `POST /file` still return a real file, at most two generated files.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies.
- **Foundational (Phase 2)**: Depends on Setup. Blocks every user story.
- **User Stories (Phase 3+)**: Depend on Foundational. US2 and US3 edit `chat-thread.tsx` after US1. US4's page edit follows US3. The school routes do not edit that page and can be written after Foundational.
- **Polish (Phase 7)**: Depends on the stories being complete.

### User Story Dependencies

- **User Story 1 (P1)**: Starts after Foundational. No dependency on another story. The independent test uses a personal OpenAI key and a picture attached on that send.
- **User Story 2 (P1)**: Starts after Foundational. `seeOpenAiPictures` can be written beside US1. The chat wiring follows US1 because both edit `chat-thread.tsx`.
- **User Story 3 (P2)**: Starts after US1. It extends the same edit path to a later send that does not attach a new picture.
- **User Story 4 (P2)**: Egress and the two school routes start after Foundational. The chat wiring follows US3 so it does not fight the follow-up edit.

### Within Each User Story

- T002 comes before T003 because classification uses the source helper.
- T010 comes before T011 and T012 because those routes call the egress behavior.
- T011 and T012 come before T013.
- No test tasks. The independent test in each phase is the check.

### Parallel Opportunities

- T002, T004, and T005 touch different files and can run together. T003 waits for T002.
- T007 can run beside T006. T008 waits for both, and it is the next edit to `chat-thread.tsx`.
- T011 and T012 touch different routes and can run together after T010.
- T006, T008, T009, and T013 all edit `chat-thread.tsx`, so they stay in phase order.
- T015 and T016 can run together after the stories are complete.

---

## Parallel Example: User Story 1

```bash
# After Setup, launch the foundation tasks that use different files:
Task: "Add source-picture selection in apps/web/src/lib/chat-context.ts"
Task: "Add editOpenAiImage and preferEditModel in packages/client-ai/src/openai.ts"
Task: "Update the orchestrator in packages/client-ai/src/orchestrate.ts"

# Then classify, and wire the personal edit:
Task: "Add picture-request classification in apps/web/src/lib/chat-context.ts"
Task: "Recreate or change an attached picture in apps/web/src/app/chat/[conversationId]/chat-thread.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational.
3. Complete Phase 3: User Story 1.
4. Stop and validate a personal OpenAI recreate in the browser.
5. Add recognition, follow-up edits, and the school key in that order.

### Incremental Delivery

1. Setup and Foundational produce the source rules, the classifier, and the personal edit call.
2. User Story 1 recreates or changes a picture attached on that send.
3. User Story 2 answers a question about the picture without drawing a new one.
4. User Story 3 keeps changing the picture just produced.
5. User Story 4 leaves "draw a cat" as a new picture, and edits through the school key only after the teacher agrees to a stronger level.

### Parallel Team Strategy

After Foundational, one person can wire the personal edit while another adds `seeOpenAiPictures` and, after US1 lands, the school egress changes. The chat page stays in story order: edit, look, follow-up, then school key and power.

---

## Notes

- [P] tasks use different files and do not depend on an unfinished task.
- [US1] through [US4] map to the stories in `specs/007-edit-source-pictures/spec.md`.
- A personal key stays in the browser. A school key stays in egress.
- Do not print, log, or return the school key or the picture bytes.
- A failed edit must not call the text-only picture endpoint.
