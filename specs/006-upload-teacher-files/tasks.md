---

description: "Task list for Upload Teacher Files"
---

# Tasks: Upload Teacher Files

**Input**: Design documents from `/specs/006-upload-teacher-files/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/teacher-files.md, quickstart.md

**Tests**: Not requested. Validate in the browser with quickstart.md.

**Organization**: Tasks are grouped by user story so each story can be implemented and checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (for example US1, US2, US3)
- Setup, Foundational, and Polish tasks have no story label

## Path Conventions

- Teacher pages and the school read route: `apps/web/src/`
- Personal read: `packages/client-ai/src/`
- School key calls: `apps/egress/src/index.ts`
- No new SQL file. Message parts and `usage_events` already exist.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Stay inside the existing web app, browser client, and egress worker

- [X] T001 Confirm this feature adds no SQL file and stays in `apps/web`, `packages/client-ai`, and `apps/egress` as listed in `specs/006-upload-teacher-files/plan.md`. Do not add a classroom tool, billing, or a model re-sorter. Do not add an attach control to the tool designer, the try page, or a school tool with no form.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: One file check, one attach control, a user message that can hold five files, and a personal read that returns text. Every story uses these.

**⚠️ CRITICAL**: No user story work starts until this phase is complete

- [X] T002 Add `acceptTeacherFile` in `apps/web/src/lib/teacher-files.ts` per `specs/006-upload-teacher-files/data-model.md` and `specs/006-upload-teacher-files/contracts/teacher-files.md`. Accept only `.docx`, `.xlsx`, `.pptx`, `.pdf`, `.txt`, `.png`, `.jpg`, and `.jpeg`. Sanitize the display name the same way a stored chat name already is, at most 80 characters. A second file that would share a stored name becomes `notes-2.docx`, then `notes-3.docx`. Refuse an empty file with "That file is empty." Refuse a data URL longer than 8 million characters, or more than about 5.5 MB of bytes, with "That file is too large to keep." Refuse any other kind with "That kind of file cannot be attached." Refuse a sixth file with "You can attach up to five files." A refusal returns the sentence and does not change the files already accepted.
- [X] T003 Add `apps/web/src/components/file-attach.tsx` and the styles it needs in `apps/web/src/app/globals.css`. The control uses `acceptTeacherFile` from `apps/web/src/lib/teacher-files.ts`. It shows each accepted name, lets the teacher remove one without dropping the others, and shows the refusal sentence beside the control. It does not own or clear the parent's typed text. A PNG or JPEG is kept as an image part with a filename. Any other accepted file is kept as a text part whose text is the data URL and whose filename is set.
- [X] T004 [P] Raise the user-message limit in `readChatMessage` in `apps/web/src/lib/chat-input.ts` from 3 parts to 6 parts: an optional text part plus at most five file parts. Keep rejecting a body that contains `apiKey`, `password`, or `vaultSecret`. A picture part is kind `image`, a `data:image/png` or `data:image/jpeg` URL no longer than 8 million characters, with a filename. A document part is kind `text`, a data URL no longer than 8 million characters, with a filename and a media type. A text part that is not a file stays within the existing 100,000 character limit. Assistant messages still fit in those six parts.
- [X] T005 [P] Add `readOpenAiFiles` in `packages/client-ai/src/openai.ts` and export it from `packages/client-ai/src/index.ts` beside `generateOpenAiFile`. The browser calls the provider with the personal key. Upload at most five files into a code interpreter container and ask for a written answer that uses those bytes. Return text only. Do not require the model to create a file, and do not turn the answer into a document. Do not change `generateOpenAiFile`. Errors stay plain and do not include the key.

**Checkpoint**: A page can accept five teacher files, and a personal key can ask the provider to read them. No page shows the control yet.

---

## Phase 3: User Story 1 - Attach a file in chat (Priority: P1) 🎯 MVP

**Goal**: On a personal OpenAI key, a teacher attaches a file in chat, the reply uses it, and the file is still downloadable after the chat is reopened.

**Independent Test**: In a chat, attach a one-page reading that names a story, ask for a three-question quiz on that story, and confirm the questions match the reading. Leave and reopen the chat. Confirm the file name is still on the message and the file can be opened again.

### Implementation for User Story 1

- [X] T006 [P] [US1] In `packages/client-ai/src/orchestrate.ts`, tell the orchestrator that files the teacher attached are context. Pass names only. Those names are not a request to create a picture or a file unless the teacher's words ask for one. When the composer has files and no other words, the decision input says the teacher attached files and did not add other words, and the part is a reply that uses those files.
- [X] T007 [P] [US1] In `apps/web/src/lib/chat-context.ts`, add a helper that returns at most the five most recent files on user messages, pictures and documents together. Do not include assistant-made files in those five. The routing brief may name files. A reply that reads attachments must not use the 4,000 character `fileExcerpt` as the text the model answers from.
- [X] T008 [US1] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, put the attach control from `apps/web/src/components/file-attach.tsx` in the composer. Allow send when there is typed text, at least one accepted file, or both. Save the user message with up to six parts through the existing message route. On a personal OpenAI key, call `readOpenAiFiles` with the helper from T007 and the teacher's words. Choose a `fileGeneration` model at the selected power level or the strongest weaker level that can read files, and do not announce a step down. If none can, do not send and do not name a model. The assistant message stores the model that wrote the text so the existing quiet info control names that model, not the teacher's file. Reopening the chat uses the download the page already renders. Do not call `readOpenAiFiles` for a school key or a Grok key in this task.

**Checkpoint**: A personal OpenAI chat can attach a file, answer from it, and show it again later. Tool pages do not attach yet.

---

## Phase 4: User Story 2 - Attach a file on a tool page (Priority: P1)

**Goal**: The report card page and a saved custom tool use the same attach control. The result uses the file for that visit only.

**Independent Test**: On the report card page, type the student name "Amina", attach a short note that says she explains her thinking clearly, and produce a comment. Confirm the comment uses that note and the name stays "Amina". Leave the page and confirm the file is gone. Repeat on a saved custom tool.

### Implementation for User Story 2

- [X] T009 [P] [US2] In `apps/web/src/app/tools/report-card/comment-form.tsx`, use `apps/web/src/components/file-attach.tsx`. A required field that is still empty still blocks the run. The file does not fill a field and does not replace typed text. On a personal OpenAI key, call `readOpenAiFiles` with the existing comment prompt plus the attached files, using a `fileGeneration` model at the selected level or the strongest weaker level. The result stays on the page. Do not write a chat message and do not store the files. Leaving the page drops them because they are page state only. Do not call the school stream and the personal read for the same run.
- [X] T010 [P] [US2] In `apps/web/src/app/tools/mine/[toolId]/tool-runner.tsx`, use the same attach control and the same personal read as T009. Required fields stay required. The written result stays on the page and is not a chat message. The usage post that already exists still sends provider, model, and token counts only, with no file, prompt, or reply. Do not add the control to `apps/web/src/app/tools/mine/designer.tsx`.

**Checkpoint**: Report card and a saved custom tool can read an attached file on a personal OpenAI key. Chat from Phase 3 still keeps its file.

---

## Phase 5: User Story 3 - Refuse a file the page cannot take (Priority: P2)

**Goal**: A wrong kind, an empty file, a file too large to keep, or a sixth file is refused in plain language before send. The rest of the page can still be sent.

**Independent Test**: Try a file of a kind the page does not accept, a file too large to keep, and a sixth file. Confirm each one is refused in plain language, nothing is sent for that file, and the text already on the page is still there.

### Implementation for User Story 3

- [X] T011 [US3] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, a refusal from `file-attach.tsx` leaves the typed message in place. The refused file is not in the pending list and is not in the next saved message. The first five stay when a sixth is refused. Two files that share a name both stay, with the later stored name using `-2` before the extension. Send still works with the text and the files that were accepted.
- [X] T012 [P] [US3] In `apps/web/src/app/tools/report-card/comment-form.tsx` and `apps/web/src/app/tools/mine/[toolId]/tool-runner.tsx`, apply the same refusal behavior as T011. An empty required field still blocks the run after a file is refused. The typed fields are not cleared.

**Checkpoint**: All three pages refuse a bad file without losing the rest of the send.

---

## Phase 6: User Story 4 - The same attach works for either key (Priority: P2)

**Goal**: A school OpenAI key reads attachments through egress. A Grok key is refused in plain language. A stronger power level is used only after the teacher agrees.

**Independent Test**: With a personal key, attach an accepted file in chat and confirm a reply that uses it. Switch to a school key and repeat on the report card page. Then set a power level that cannot read the file, confirm the page asks before using a stronger level, choose no, and confirm the file was not treated as read.

### Implementation for User Story 4

- [X] T013 [P] [US4] Add egress `POST /read` in `apps/egress/src/index.ts` per `specs/006-upload-teacher-files/contracts/teacher-files.md`. Open the sealed key in memory, upload at most five files to a code interpreter container, and return `{ "text" }` for the written answer. Do not return a generated file and do not choose a different model. Remove any `sk-` text from errors. Return a failure with no key. Do not log the key or the file bytes. Do not change the streak.
- [X] T014 [US4] Add `POST /api/org/chat/read` in `apps/web/src/app/api/org/chat/read/route.ts`. Require a signed-in teacher. Reject a body that contains `apiKey`, `password`, `vaultSecret`, or `schoolKey`. `provider` must be `openai`; otherwise return `400` "Pictures and files need an OpenAI key." and do not change `organizations.org_key_fail_streak`. `level` is `extreme`, `high`, `medium`, or `low`. `toolId` is `chat`, `report-card`, or the custom tool's id. `files` is 1 to 5 items, each with filename, media type, and data URL. Reject an empty file, a data URL longer than 8 million characters, a file over about 5.5 MB, a sixth file, or a kind `acceptTeacherFile` would refuse, with `400`, and do not change the streak. Choose a `fileGeneration` model at the posted level or the strongest weaker level. If none can, return `400` "That request is not available at the selected power level." and do not change the streak. Do not choose a stronger model. Success returns `{ "model", "text" }`, sets the streak to 0, and writes one `usage_events` row only when `toolId` is `chat`. That row has tool `chat`, provider `openai`, the model, and status `completed`, with no file, prompt, or reply. A provider failure or empty text returns `502` "The file could not be read." and increments the streak by 1.
- [X] T015 [P] [US4] In `apps/web/src/components/power-increase-dialog.tsx`, allow the attached-file question without changing the existing generation phrases. The attached-file body is "It looks like you're asking to use an attached file, but this is not available at the selected power level. Should we increase the level?" Yes and No only. No continue-without button. Escape, backdrop, and No all mean No. The dialog does not name a model or the destination level.
- [X] T016 [US4] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, when the selected key is school OpenAI and the send has teacher files, call `POST /api/org/chat/read` instead of the written stream. Do not call both. Ask with the dialog from T015 before a stronger level. Yes saves the weakest `fileGeneration` level and then sends the whole request. No leaves the saved level, leaves the files attached, and sends nothing. A Grok key shows "Pictures and files need an OpenAI key." and does not treat the file as read. That refusal does not change the streak. A picture or file the teacher asked the assistant to create still uses the existing generation routes. Those routes still return at most two generated files.
- [X] T017 [P] [US4] In `apps/web/src/app/tools/report-card/comment-form.tsx`, when files are attached and the school OpenAI key is selected, call `POST /api/org/chat/read` with `toolId` `report-card` instead of `/api/org/complete`. Do not call both. Use the same Yes/No question as T016. A Grok key shows "Pictures and files need an OpenAI key." The file stays page state only.
- [X] T018 [P] [US4] In `apps/web/src/app/tools/mine/[toolId]/tool-runner.tsx`, when files are attached and the school OpenAI key is selected, call `POST /api/org/chat/read` with that tool's id instead of `/api/tools/mine/run`. Do not call both. Use the same Yes/No question as T016. The existing usage post still omits the file. A Grok key shows "Pictures and files need an OpenAI key."

**Checkpoint**: Personal and school OpenAI both read an attached file. Grok refuses. The power question appears only when a stronger level is required.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Confirm the stories work together and the out-of-scope pages stayed unchanged

- [X] T019 Run the checks in `specs/006-upload-teacher-files/quickstart.md` for chat, the report card, a saved custom tool, a refused file, a school key, and the power question.
- [X] T020 [P] Confirm `apps/web/src/app/tools/mine/designer.tsx`, the try page, a school tool with no form, and the Speak button have no attach control. Spoken mode does not upload a pending file. A typed send still includes files that are already attached.
- [X] T021 [P] Confirm `generateOpenAiFile` in `packages/client-ai/src/openai.ts` and egress `POST /file` still return a real file, at most two generated files, and do not treat a teacher attachment as a generated document.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies.
- **Foundational (Phase 2)**: Depends on Setup. Blocks every user story.
- **User Stories (Phase 3+)**: Depend on Foundational. US2 follows US1 only where both would edit the same page; they do not. US3 follows US1 and US2 because it edits the pages those stories wire. US4 follows US1 and US2 because it replaces the send path when a school key is selected.
- **Polish (Phase 7)**: Depends on the stories being complete.

### User Story Dependencies

- **User Story 1 (P1)**: Starts after Foundational. No dependency on another story. The independent test uses a personal OpenAI key.
- **User Story 2 (P1)**: Starts after Foundational. Independently testable on the report card and a saved custom tool. It does not edit `chat-thread.tsx`.
- **User Story 3 (P2)**: Starts after US1 and US2, because the refusal must leave the text those pages already collect.
- **User Story 4 (P2)**: Starts after US1 and US2. Egress `/read` and the web route can be written earlier, but the page edits follow US3 so they do not fight the refusal behavior.

### Within Each User Story

- The shared checker in T002 comes before the control in T003.
- Egress `POST /read` in T013 comes before the web route in T014.
- The web route and the power question come before the school send path in T016, T017, and T018.
- No test tasks. The independent test in each phase is the check.

### Parallel Opportunities

- T004 and T005 touch different files and can run together with T002.
- T006 and T007 touch different files and can run together before T008.
- T009 and T010 touch different pages and can run together.
- T011 and T012 touch different pages and can run together.
- T013 and T015 touch different files and can run together. T014 waits for T013.
- T017 and T018 can run together after T014 and T015. T016 also waits for those, and it is the only remaining edit to `chat-thread.tsx`.
- T008, T011, and T016 all edit `chat-thread.tsx`, so they stay in phase order.

---

## Parallel Example: User Story 1

```bash
# After Foundational, launch the two context tasks together:
Task: "Tell the orchestrator attached files are context in packages/client-ai/src/orchestrate.ts"
Task: "Add the latest-five user-file helper in apps/web/src/lib/chat-context.ts"

# Then wire the chat page:
Task: "Attach and read files in apps/web/src/app/chat/[conversationId]/chat-thread.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational.
3. Complete Phase 3: User Story 1.
4. Stop and validate a personal OpenAI chat attachment in the browser.
5. Add tool pages, refusals, and the school key in that order.

### Incremental Delivery

1. Setup and Foundational produce the checker, the control, and the personal read.
2. User Story 1 keeps a chat file and answers from it.
3. User Story 2 uses the same control on a tool page without storing the file.
4. User Story 3 refuses a bad file without losing the rest of the send.
5. User Story 4 reads through the school key and asks before a stronger power level.

### Parallel Team Strategy

After Foundational, one person can wire chat while another wires the report card and the custom tool. The refusal pass and the school pass then edit those same pages in story order. Egress `POST /read` and the power-question copy can be written beside each other before the pages call them.

---

## Notes

- [P] tasks use different files and do not depend on an unfinished task.
- [US1] through [US4] map to the stories in `specs/006-upload-teacher-files/spec.md`.
- A personal key stays in the browser. A school key stays in egress.
- Do not print, log, or return the school key or the file bytes.
- Five is the limit for files the teacher attaches. A file the assistant makes is still at most two.
