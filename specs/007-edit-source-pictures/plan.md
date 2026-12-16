# Implementation Plan: Edit Source Pictures

**Branch**: `007-edit-source-pictures` | **Date**: 2026-11-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/007-edit-source-pictures/spec.md`, plus the request to keep picture turns on the provider's Responses API so a follow-up still has the picture.

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

A chat turn that has a picture, or that asks for one, is one Responses call. The chat model is given the image tool and left to decide whether to answer in words, change a picture already in the thread, or make a new picture. The next turn sends the previous response id, so the picture stays in the conversation without a word list choosing an endpoint. The final picture is still saved on the message. A personal key calls from the browser. A school key stays on egress. A failed change does not fall back to a text-only picture.

## Technical Context

**Language/Version**: TypeScript on Node.js and Next.js 15.5 (App Router, React 19). The egress worker is the existing small Node HTTP server.

**Primary Dependencies**: `@teatime/client-ai` for the power-level choice, the Responses picture call, and the capability map. `@teatime/db` for message parts, the conversation's response id, and usage rows. No new provider SDK. Egress does not import the web app or the browser client. The browser and egress already call `POST /v1/responses` for files.

**Storage**: Postgres. A source picture and a changed picture stay message parts. One new SQL file adds two nullable text columns on `conversations`: the latest provider response id, and whether that id belongs to the personal key or the school key. Usage rows stay as they are.

**Testing**: No project test runner. Validation is the browser guide in [quickstart.md](./quickstart.md).

**Target Platform**: A signed-in teacher in the browser at `http://localhost:3000`. Egress at `http://localhost:3001`, called by the web server and not used as a public teacher URL.

**Project Type**: Web application plus the existing egress worker. Chat is the only teacher page that changes. The Responses picture call lives in `packages/client-ai` and `apps/egress`. The school route lives in `apps/web`.

**Performance Goals**: One picture turn is one Responses call. The call may stream up to two partial pictures into the pending reply, then replace them with the final picture. No throughput target. One turn sends at most five new pictures, which is the number of files one send can already carry.

**Constraints**: A personal key never leaves the browser. A school key never reaches the browser, a page, an error, a usage row, or a log. The stored response id is not a key and is not prompt text. It is sent only with the same key owner that created it. Each new picture must already fit a chat: a PNG or JPEG data URL no longer than 8 million characters. The server does not raise the power level on its own. A failed picture turn must not call the text-only picture endpoint. Spoken mode, the report card, a custom tool, the tool designer, and a school tool with no form do not gain a picture-changing result. No painted mask and no new drawing control.

**Scale/Scope**: Chat only. One personal Responses helper and one school respond route. No billing, no new classroom tool, and no new table.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Pre-research | Post-design |
| --- | --- | --- |
| I. Plain language, and student work stays unsaved unless the teacher saves it | Pass. The sentences stay the ones in the spec. Chat pictures stay on the chat, which is already stored. Tool pages do not start keeping pictures. | Pass. [contracts/source-pictures.md](./contracts/source-pictures.md) uses "The picture could not be changed." and "There is no picture to use." No new classroom tool is invented. |
| II. A personal key never leaves the browser | Pass. The personal Responses call is made from the browser, as the file calls already are. The page may save the response id. It does not send the key with that save. School routes keep rejecting `apiKey`, `password`, `vaultSecret`, and `schoolKey`. | Pass. See [research.md](./research.md). The provider stores that response on the teacher's own key so the next turn can continue it. |
| III. A school key never reaches a teacher device, and only egress can hold it | Pass. A school picture turn goes through egress, which already holds the seal secret. The web server forwards the sealed key and returns the picture, the written answer, and the response id. | Pass. Egress does not log the key or the picture bytes. Errors have key-shaped text removed. The response id is not the key. |
| IV. Capability, power level, quiet step-down, consent, quiet model disclosure, real files | Pass. The chat model is chosen for the reply. The image tool is a `gpt-image` model at the selected level or below. A weaker model is used quietly. A stronger level still needs the question already used before a picture is made. The info control names the model that produced the text or the picture. The changed picture is a real picture. | Pass. The server picks both models at the posted level or below and refuses when the picture tool is required and none can. It does not step up by itself. A failed picture turn is not replaced by a text-only picture. |
| V. Same app, no Firebase, Postgres stays private | Pass. No new service and no new public database port. Billing is not added. | Pass. One SQL file adds two nullable columns. No Stripe secret. |

No gate failed. Live voice stays the only exception to the power-level question, and this feature does not use that exception.

## Project Structure

### Documentation (this feature)

```text
specs/007-edit-source-pictures/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── source-pictures.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/db/sql/0011_conversation_response.sql
packages/db/src/schema.ts
packages/client-ai/src/openai.ts          # personal Responses picture turn
packages/client-ai/src/orchestrate.ts     # a picture request may offer the image tool; it does not choose the endpoint

apps/egress/src/index.ts                  # school Responses picture turn

apps/web/src/
├── lib/chat-store.ts                     # read and save the conversation response id
├── app/api/org/chat/respond/route.ts     # school picture turn; the key stays on egress
└── app/chat/[conversationId]/chat-thread.tsx
```

**Structure Decision**: Chat picture work is one Responses call. A personal call stays in the browser client. A school call is a new respond route in front of egress, because one turn can contain both words and a picture. Message parts, the response id, and usage rows are described in [data-model.md](./data-model.md). `tasks.md` still describes the earlier picture-edit call and is replaced by a later tasks pass, not by this plan.

## Complexity Tracking

No constitution violations.
