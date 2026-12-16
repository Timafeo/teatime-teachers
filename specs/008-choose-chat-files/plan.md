# Implementation Plan: Choose Chat Files

**Branch**: `008-choose-chat-files` | **Date**: 2026-11-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/008-choose-chat-files/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

The first time a teacher file is saved in a chat, one short label is stored on that file for the model only. The teacher never sees that sentence. A later file-reading turn always uploads the files attached to the latest message. A small text call then sees only the names and labels of earlier teacher files and returns which of those this request still needs. The read uploads that set, at most five files, and does not upload the rest. A personal key does both calls from the browser. A school key does both through egress.

## Technical Context

**Language/Version**: TypeScript on Node.js and Next.js 15.5 (App Router, React 19). The egress worker is the existing small Node HTTP server.

**Primary Dependencies**: `@teatime/client-ai` for the power-level choice, the file read, and the short text calls. `@teatime/db` for the label column and usage rows. No new provider SDK. Egress does not import the web app or the browser client.

**Storage**: Postgres. One new SQL file adds a nullable text column on `message_parts` for the label. The file bytes stay on the part they already use. No new table. Usage rows stay as they are and do not gain the label.

**Testing**: No project test runner. Validation is the browser guide in [quickstart.md](./quickstart.md).

**Target Platform**: A signed-in teacher in the browser at `http://localhost:3000`. Egress at `http://localhost:3001`, called by the web server and not used as a public teacher URL.

**Project Type**: Web application plus the existing egress worker. Chat is the only teacher page that changes.

**Performance Goals**: A label is written once per teacher file. A later turn uploads only the chosen files, not every earlier file and not a fixed last five. One request still sends at most five files. No throughput target.

**Constraints**: A personal key never leaves the browser. A school key never reaches the browser, a page, an error, a usage row, or a log. The label is one sentence, at most 240 characters, and it does not record a student's answers, a score, or a name. The chooser receives names and labels, not file bytes. A failed label or a failed choice does not block the teacher's request and does not change the school failure streak. Describing or choosing does not ask the teacher to raise the power level. Picture turns keep the picture behavior they already have. Spoken mode, the report card, a custom tool, the tool designer, and a school tool with no form do not label files.

**Scale/Scope**: Chat file reads and chat file creation. One label helper, one choice helper, and two school routes. No billing, no new classroom tool, and no vector store.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Pre-research | Post-design |
| --- | --- | --- |
| I. Plain language, and student work stays unsaved unless the teacher saves it | Pass. No new sentence is shown for a successful label. The existing file sentence stays. The label is kept with the chat file, which is already stored, and it is not a score or a set of answers. Tool pages do not start keeping files. | Pass. [contracts/choose-chat-files.md](./contracts/choose-chat-files.md) does not add a teacher-facing message for the label. The label cap and the instruction forbid answers, scores, and names. |
| II. A personal key never leaves the browser | Pass. The personal label and the personal choice call the provider from the browser. Saving the label does not send the key. School routes reject `apiKey`, `password`, `vaultSecret`, and `schoolKey`. | Pass. See [research.md](./research.md). The saved label is the sentence, not the key. |
| III. A school key never reaches a teacher device, and only egress can hold it | Pass. A school label and a school choice go through egress. The web server returns the sentence or the chosen ids. | Pass. Egress does not log the key, the file bytes, or the label. Errors have key-shaped text removed. |
| IV. Capability, power level, quiet step-down, consent, quiet model disclosure, real files | Pass. A PDF label uses a file-capable model at the selected level or below. A text label and the choice use a chat model at that level or below. A weaker model is used quietly. Neither call asks to raise the level. The file read the teacher asked for keeps the question it already has. The info control stays on the reply, not on the label. | Pass. The server does not step up by itself. A missing model skips the label or the choice and still runs the teacher's request with the files on the latest message. |
| V. Same app, no Firebase, Postgres stays private | Pass. No new service and no new public database port. Billing is not added. | Pass. One SQL file adds one nullable column. No Stripe secret. |

No gate failed. Live voice stays the only exception to the power-level question, and this feature does not use that exception.

## Project Structure

### Documentation (this feature)

```text
specs/008-choose-chat-files/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── choose-chat-files.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/db/sql/0012_file_label.sql
packages/db/src/schema.ts

packages/client-ai/src/openai.ts          # one-sentence label, and the choice call

apps/egress/src/index.ts                  # school label and school choice

apps/web/src/
├── lib/chat-context.ts                   # which files are candidates; the latest message wins
├── app/api/org/chat/label/route.ts
├── app/api/org/chat/choose/route.ts
├── app/api/conversations/[id]/messages/[messageId]/label/route.ts
└── app/chat/[conversationId]/chat-thread.tsx
```

**Structure Decision**: The label is a column on the file's message part. The chooser runs only for a chat turn that would re-upload earlier teacher files. Picture turns do not use it. Personal calls stay in the browser. School calls are two small routes in front of egress. `tasks.md` is a later tasks pass, not this plan.

## Complexity Tracking

No constitution violations.
