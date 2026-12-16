---

description: "Task list for Choose Chat Files"
---

# Tasks: Choose Chat Files

**Input**: Design documents from `/specs/008-choose-chat-files/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/choose-chat-files.md, quickstart.md

**Tests**: Not requested. Validate in the browser with quickstart.md.

**Organization**: Tasks are grouped by user story so each story can be implemented and checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (for example US1, US2, US3)
- Setup, Foundational, and Polish tasks have no story label

## Path Conventions

- Chat page and school routes: `apps/web/src/`
- Personal provider calls: `packages/client-ai/src/`
- School key calls: `apps/egress/src/index.ts`
- Label column: `packages/db/sql/0012_file_label.sql` and `packages/db/src/schema.ts`

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Stay inside the existing web app, browser client, and egress worker

- [X] T001 Confirm this feature adds only the label column in `packages/db/sql/0012_file_label.sql` and stays in the files listed in `specs/008-choose-chat-files/plan.md`. Do not add a classroom tool, a vector store, billing, or a new power-level question. Do not label files on the report card, a custom tool, the tool designer, the try page, spoken mode, or a school tool with no form.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Store a label on a teacher file and know which files are on the latest message. Every story uses these.

**⚠️ CRITICAL**: No user story work starts until this phase is complete

- [X] T002 Add nullable `file_label` text to `message_parts` in `packages/db/sql/0012_file_label.sql` and `packages/db/src/schema.ts`. The column stays null until a label is saved. Do not add a table. Do not store a label in `usage_events`.
- [X] T003 Return `fileLabel` from `conversationMessages` in `apps/web/src/lib/chat-store.ts`. Add the same optional field to the chat part type used by `apps/web/src/app/chat/[conversationId]/page.tsx` and `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`. Do not render `fileLabel` anywhere a teacher can read it: not in the message, beside the file, in a control, in the download name, or in the reply.
- [X] T004 Add file selection in `apps/web/src/lib/chat-context.ts` per `specs/008-choose-chat-files/data-model.md`. The latest set is every teacher file on the latest user message, in attach order. A candidate is an earlier user part with a filename and a data URL; each candidate carries its part id, filename, and `fileLabel` when present. An assistant file is neither. When the latest message already has five files, return no candidates. The chosen set is the latest files plus returned earlier ids, and the total stays at most five. A failed choice means the latest files only.

**Checkpoint**: A reloaded chat can see each teacher file's label without showing it. The page can name the latest files and the earlier candidates. No provider call runs yet.

---

## Phase 3: User Story 1 - A file is described once, in private (Priority: P1) 🎯 MVP

**Goal**: The first time a teacher file is saved in a personal OpenAI chat, one private sentence is stored on that file, and the reply the teacher asked for still runs.

**Independent Test**: In a new chat, attach a mark scheme and a student paper and ask for a grade. Confirm a grade arrives, both files remain on the message, and no extra message appears that describes the files.

### Implementation for User Story 1

- [X] T005 [P] [US1] Add `labelOpenAiFile` in `packages/client-ai/src/openai.ts` and export it from `packages/client-ai/src/index.ts`. For a Word file or `.txt`, `.md`, or `.csv`, send the text the page can already extract to a chat model at the selected power level or the strongest weaker level. For a PDF or any other file, use the existing personal file read with a `fileGeneration` model at that level or below. The instructions require one sentence naming the kind of document and forbid the student's answers, a score, and a name. Return that sentence clipped to 240 characters. Return an empty string when no suitable model exists or the provider fails. Do not ask the teacher to raise the power level. Do not return the excerpt.
- [X] T006 [P] [US1] Add `POST /api/conversations/{conversationId}/messages/{messageId}/label` in `apps/web/src/app/api/conversations/[id]/messages/[messageId]/label/route.ts`. Require the signed-in owner of the conversation. Reject a body that contains `apiKey`, `password`, `vaultSecret`, or `schoolKey`. Accept `{ "partId", "fileLabel" }`. Store `fileLabel` on that user part only when `file_label` is still null, after clipping it to 240 characters. Do not call a provider. Do not write a usage row.
- [X] T007 [US1] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, after a personal OpenAI send saves a new teacher file whose `fileLabel` is empty, call `labelOpenAiFile` and then T006. Do this once per file. Keep the existing thinking state. Do not show the label to the teacher in any form. If the label call returns an empty string, continue the teacher's request and leave `file_label` null. Do not label an assistant file. Do not label again when `fileLabel` is already present. Do not wire the school key or the choice of earlier files in this task.

**Checkpoint**: A personal OpenAI chat stores one hidden label on each new teacher file and still answers the request. A failed label does not stop the reply.

---

## Phase 4: User Story 2 - The next paper uses the mark scheme, not the previous paper (Priority: P1)

**Goal**: A later personal OpenAI request sends the files just attached, plus only the earlier teacher files that request still needs.

**Independent Test**: Grade one paper against a mark scheme. Attach a second, different paper and ask for a grade without attaching the mark scheme again. Confirm the second grade follows the mark scheme and does not treat the first student's work as part of the second paper.

### Implementation for User Story 2

- [X] T008 [US2] Add `chooseOpenAiFiles` in `packages/client-ai/src/openai.ts` and export it from `packages/client-ai/src/index.ts`. Call a chat model at the selected power level or the strongest weaker level. The input is the teacher's latest words plus each candidate's part id, filename, and label, or the filename alone when the label is empty. Send no data URL. Instructions: a standing reference stays; an earlier student paper is left out when the new message is another student paper; include a file when the teacher asks to use or compare it; include a file when its name or label does not show whether it is still needed and room remains. Return only ids from the candidate list. Return no ids when no chat model exists or the provider fails. Do not ask the teacher to raise the power level.
- [X] T009 [US2] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, for a personal OpenAI file read or file creation, stop calling `latestTeacherFiles` for the whole chat. Upload the chosen set from T004 and T008. The prompt includes this line: earlier written results belong to earlier work and are not this student's answers or score unless the teacher asked to compare them. Do not name the files that were left out, and do not send their bytes or their labels. When T008 returns no ids, send the latest files only. Picture turns do not call T005 or T008.

**Checkpoint**: A second student paper on a personal OpenAI key is read with the mark scheme and that paper. The first student paper stays on its earlier message and is not uploaded again.

---

## Phase 5: User Story 3 - A long run of papers stays the same shape (Priority: P2)

**Goal**: After several papers, the next paper still uses the mark scheme rather than the most recent pile of scripts.

**Independent Test**: After a mark scheme and several graded papers, attach another new paper and ask for a grade. Confirm the mark scheme is still used and the earlier papers are not sent with it.

### Implementation for User Story 3

- [X] T010 [US3] In `packages/client-ai/src/openai.ts` and `apps/web/src/lib/chat-context.ts`, keep the five-file ceiling when more earlier files exist than the room beside the latest message. The latest files take the room first. The choice must be able to return a standing reference, such as a mark scheme, instead of the newest student papers. When the teacher asks to compare the new paper with an earlier paper, that earlier paper's id may be returned while the total remains at most five. Do not fall back to the last five teacher files in the chat.

**Checkpoint**: A third paper is still graded from the mark scheme and that paper. A comparison request may include the earlier paper the teacher named.

---

## Phase 6: User Story 4 - Either key, and the same chat limits (Priority: P2)

**Goal**: A school OpenAI key labels a new file and chooses earlier files the same way, without moving the key or recording the label in usage.

**Independent Test**: Repeat one second-paper grade on a school key. On a Grok key, attach a file and confirm "Pictures and files need an OpenAI key." and that no description message appears.

### Implementation for User Story 4

- [X] T011 [P] [US4] In `apps/egress/src/index.ts`, add `POST /label` and `POST /choose`. Both require the existing egress auth and open the school key only in memory. `/label` writes the same one-sentence label as T005: a chat model for an excerpt, a `fileGeneration` model for a PDF or other file, at the posted level or below, clipped to 240 characters, with no answers, score, or name. `/choose` follows T008 and accepts no data URL. Return an empty label or no ids on failure. Do not log the key, the file bytes, the excerpt, or the label.
- [X] T012 [P] [US4] Add `POST /api/org/chat/label` in `apps/web/src/app/api/org/chat/label/route.ts` and `POST /api/org/chat/choose` in `apps/web/src/app/api/org/chat/choose/route.ts`, matching `specs/008-choose-chat-files/contracts/choose-chat-files.md`. Require a signed-in teacher whose school choice can be `openai:school`. Reject `apiKey`, `password`, `vaultSecret`, and `schoolKey`. A provider other than `openai` returns `400` "Pictures and files need an OpenAI key." and does not change `organizations.org_key_fail_streak`. No suitable model, a failed label, and a failed choice return an empty label or no ids and do not change the streak. A call that reaches the provider writes one `usage_events` row for tool `chat`, provider `openai`, the model, status, and token counts when returned, with no label, no file, no prompt, and no reply.
- [X] T013 [US4] In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, use T012 for a school OpenAI label and a school OpenAI choice, then run the existing school file read or file creation with the chosen files only. Save a school label through T006. Do not ask to raise the power level for the label or the choice. The file read the teacher asked for keeps the power question it already has. A Grok key shows "Pictures and files need an OpenAI key." before any label or choice call.

**Checkpoint**: A school key grades a later paper from the mark scheme and that paper. The school key never reaches the browser. A usage row from the label or the choice has no label text.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Keep picture turns and other pages on their current behavior, then run the browser guide

- [X] T014 In `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, confirm a picture turn does not call the label route or the choice route, and that report-card, custom-tool, designer, try, and spoken-mode pages do not import the new helpers.
- [ ] T015 Run `specs/008-choose-chat-files/quickstart.md` in the browser. Leave the school failure count unchanged except where a file read actually fails.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies.
- **Foundational (Phase 2)**: Depends on Setup. Blocks every user story.
- **User Stories (Phase 3+)**: Depend on Foundational. US2 depends on US1's saved label being available. US3 depends on the US2 choice. US4 depends on US1 and US2 so the school path can call the same rules.
- **Polish**: Depends on the stories being present.

### User Story Dependencies

- **User Story 1 (P1)**: Starts after Foundational. No other story required.
- **User Story 2 (P1)**: Starts after US1, because a later turn chooses from labels US1 stored.
- **User Story 3 (P2)**: Starts after US2. It tightens the same choice; it does not add a new page.
- **User Story 4 (P2)**: Starts after US2. T011 and T012 can run together. T013 waits for both and for the personal chat path.

### Parallel Opportunities

- T005 and T006 touch different files and can run together after Foundational.
- T011 and T012 touch different files and can run together after US2.
- T007, T009, T013, and T014 all edit `chat-thread.tsx` and stay sequential.

---

## Parallel Example: User Story 1

```text
T005 labelOpenAiFile in packages/client-ai/src/openai.ts
T006 POST label route in apps/web/src/app/api/conversations/[id]/messages/[messageId]/label/route.ts
```

T007 waits for both, then wires the personal chat.

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 and Phase 2.
2. Complete Phase 3.
3. Stop and check the independent test: a first grade leaves both files on the message and adds no description message.

### Incremental Delivery

1. Foundation, then a private label on a personal chat.
2. The next paper uses the mark scheme and not the previous paper.
3. A longer run still prefers the mark scheme, and a comparison can name an earlier paper.
4. The school key follows the same choice without storing the label in usage.

---

## Notes

- [P] tasks use different files and do not depend on an unfinished task.
- The label is one sentence of at most 240 characters. It names the kind of document. It does not record answers, a score, or a name.
- Five files remains the ceiling. Files on the latest message take the room first.
- A failed label or a failed choice does not change `organizations.org_key_fail_streak`.
