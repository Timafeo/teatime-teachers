# Implementation Plan: Upload Teacher Files

**Branch**: `006-upload-teacher-files` | **Date**: 2026-11-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/006-upload-teacher-files/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

A teacher can attach up to five of their own files before sending, in chat, on the report card page, and on a saved custom tool. The same attach control is used in all three places. Chat keeps each file on the message that sent it. A tool page uses the files for that visit only and does not store them. The reply is grounded by sending those files to the provider's code interpreter, the same official file path the product already uses when the assistant makes a file. A personal key still calls the provider from the browser. A school key still stays on egress. The selected key does not change. If the selected power level cannot read files, the teacher is asked before a stronger level is used.

## Technical Context

**Language/Version**: TypeScript on Node.js and Next.js 15.5 (App Router, React 19). The egress worker is the existing small Node HTTP server.

**Primary Dependencies**: `@teatime/client-ai` for the power-level choice, the file-reading call, and the capability map. `@teatime/db` for the existing message parts and usage rows. No new provider SDK. Egress does not import the web app or the browser client.

**Storage**: Postgres tables that already exist. A chat file is a message part, as a generated file already is. A tool-page file is page state only. No new SQL file.

**Testing**: No project test runner. Validation is the browser guide in [quickstart.md](./quickstart.md).

**Target Platform**: A signed-in teacher in the browser at `http://localhost:3000`. Egress at `http://localhost:3001`, called by the web server and not used as a public teacher URL.

**Project Type**: Web application plus the existing egress worker. The attach control and the three teacher pages live in `apps/web`. A school read goes through `apps/egress`.

**Performance Goals**: Attaching a file and sending it from chat takes under a minute for one accepted file. No throughput target. One send reads at most five files in one provider call.

**Constraints**: A personal key never leaves the browser. A school key never reaches the browser, a page, an error, a usage row, or a log. One file must fit the size a chat can already keep: a data URL no longer than 8 million characters, and no more than about 5.5 MB of bytes. Five such files is the most one send accepts. The server does not raise the power level on its own. A generated file stays a real file. Spoken mode does not attach a file. The tool designer, the try page, and a school tool with no form do not gain an attach control.

**Scale/Scope**: One shared attach control, the chat composer, the report card form, and a saved custom tool. One browser read helper, one web route, and one egress operation. No billing, no new classroom tool, and no new table.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Pre-research | Post-design |
| --- | --- | --- |
| I. Plain language, and student work stays unsaved unless the teacher saves it | Pass. Refusals use plain sentences. Chat files are kept because chats are already kept. A tool file and a tool result stay unsaved. | Pass. The same sentences are in [contracts/teacher-files.md](./contracts/teacher-files.md). No new classroom tool is invented. |
| II. A personal key never leaves the browser | Pass. The personal read calls the provider from the browser. New routes reject `apiKey`, `password`, `vaultSecret`, and `schoolKey`. | Pass. See [research.md](./research.md). Saving a chat file does not send the key. |
| III. A school key never reaches a teacher device, and only egress can hold it | Pass. A school read is made by egress, which already holds the seal secret. The web server forwards the sealed key and the file bytes, and returns only the written reply. | Pass. Egress does not log the key or the file bytes. Errors have key-shaped text removed. A tool file is not stored. |
| IV. Capability, power level, quiet step-down, consent, quiet model disclosure, real files | Pass. Reading an attachment asks for the file capability. A weaker model is used quietly. A stronger level still needs a question. The info control stays on the reply. Generating a file is unchanged. | Pass. The server picks a file-capable model at the posted level or below and refuses when none can. It does not step up by itself. The question says the teacher is asking to use an attached file, not to generate one. |
| V. Same app, no Firebase, Postgres stays private | Pass. No new service and no new public database port. Billing is not added. | Pass. No SQL file and no Stripe secret. |

No gate failed. Live voice stays the only exception to the power-level question, and this feature does not use that exception.

## Project Structure

### Documentation (this feature)

```text
specs/006-upload-teacher-files/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── teacher-files.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/client-ai/src/openai.ts          # browser read of attached files with the personal key

apps/egress/src/index.ts                  # open the school key and read the attached files

apps/web/src/
├── components/file-attach.tsx            # one attach control for chat and both tool pages
├── lib/teacher-files.ts                  # kind, size, and count checks shared by the three pages
├── lib/chat-input.ts                     # a user message may hold text plus up to five files
├── lib/chat-context.ts                   # names for the orchestrator; bytes are not the excerpt
├── app/api/org/chat/read/route.ts        # school read; no key in the response
├── app/chat/[conversationId]/chat-thread.tsx
├── app/tools/report-card/comment-form.tsx
└── app/tools/mine/[toolId]/tool-runner.tsx
```

**Structure Decision**: The three pages share one attach control and one validation module. A personal read stays in the browser client. A school read is one new web route in front of one new egress operation. Message parts and usage rows stay on the tables in [data-model.md](./data-model.md).

## Complexity Tracking

No constitution violations.
