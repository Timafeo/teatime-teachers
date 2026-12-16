# Implementation Plan: Choose Power Level

**Branch**: `001-choose-power-level` | **Date**: 2026-11-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-choose-power-level/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Teachers keep choosing Extreme, High, Medium, or Low. Chat no longer asks them to pick a picture or a file. After Send, the browser asks a Low-level model for a fixed decision that lists every part of the message. Each part then runs at the chat tool's saved level, stepping down quietly when a weaker level can do that part. When a part needs a stronger level, one dialog asks for consent before anything is generated. Yes saves the new level and runs the whole request. No stops. A third choice appears only when some parts can already be done, and it runs those parts at the current level.

The power rules, the capability map, the per-tool level in this browser, and the quiet info control already exist. This plan adds the routing decision, the consent dialog, and a single Send action. It does not add the admin re-sorter, school egress, or Area 3.

## Technical Context

**Language/Version**: TypeScript on Node 22 and Next.js 15.5 (App Router, React 19). The browser calls OpenAI directly.

**Primary Dependencies**: Existing `@teatime/client-ai` (`chooseModel`, capability map, `streamOpenAiChat`, `generateOpenAiImage`, `generateOpenAiFile`). No new server framework and no new provider SDK.

**Storage**: The tool's power level stays in this browser under `teatime-power:${userId}:${toolId}`. Chat messages stay in Postgres. Each visible assistant message keeps the model that produced it in `messages.model`. The routing decision is not stored.

**Testing**: No project test runner. Validation is the browser guide in [quickstart.md](./quickstart.md). Pure level and decision helpers live in `packages/client-ai` so a runner can cover them later.

**Target Platform**: Teacher's browser at `http://localhost:3000` for this feature. Personal provider calls leave the browser. The server does not receive the API key.

**Project Type**: Web application. Teacher UI in `apps/web`. Shared provider logic in `packages/client-ai`.

**Performance Goals**: A clear chat send makes one routing call, then one provider call per part. A broken routing decision is attempted at most 3 times. No throughput target.

**Constraints**: The routing call uses the teacher's own key and a Low text model. It must come back in the fixed form in [contracts/orchestrator-decision.schema.json](./contracts/orchestrator-decision.schema.json). A stronger level is used only after Yes. Model names stay on the quiet info control. A file part is a real file. The report-card form is not routed.

**Scale/Scope**: Two current tools, chat and report card. One saved level per teacher per tool in this browser. One routing decision per chat send. Picture, file, and reply may all come back from that send.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Pre-research | Post-design |
| --- | --- | --- |
| I. Plain language, and student work stays unsaved unless the teacher saves it | Pass. Dialog copy is the sentence in the spec. Report-card output is still not stored. | Pass. The dialog and the plain failure sentence name the kind of work, not a model. |
| II. A personal key never leaves the browser | Pass. Routing uses the key already opened in the browser. No new route accepts `apiKey`, `password`, or `vaultSecret`. | Pass. The decision contract is a browser-side parse of the provider response. |
| III. A school key stays on egress | Pass. This feature does not touch school keys, Stripe, or billing. | Pass. Unchanged. |
| IV. Capability, power level, quiet step-down, consent before a stronger level, quiet model disclosure, real files | Pass. `chooseModel` already steps down. The new dialog is the consent path. | Pass. See [research.md](./research.md). Yes writes the saved level before the part calls. Each visible part keeps its own info control. |
| V. Same app, no Firebase, Postgres stays private | Pass. No deploy or database-publish change. | Pass. No new table. |
| Feature boundary | Pass. No Area 3 tools, no admin re-sorter, no extension port. | Pass. The try page is not a teacher tool and is left unchanged. |

No gate failed. Complexity tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-choose-power-level/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── orchestrator-decision.schema.json
│   └── power-increase-dialog.md
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
packages/client-ai/src/
├── power-level.ts       # saved-level choice, step-down, weakest level that covers blocked parts
├── orchestrate.ts       # fixed decision, parse, unclear versus retry
├── openai.ts            # one non-streaming structured call used by the router
├── capabilities.ts
└── index.ts

apps/web/src/
├── components/power-level.tsx
├── components/power-increase-dialog.tsx
├── components/model-info.tsx
├── lib/use-power-level.ts
├── app/chat/[conversationId]/chat-thread.tsx
├── app/chat/chat-home.tsx
└── app/tools/report-card/comment-form.tsx
```

**Structure Decision**: The existing web app and client library stay the structure. Routing and level math belong in `packages/client-ai` because both chat and the report-card form need the same consent rule. The dialog and the single Send action belong in `apps/web`. Chat storage stays on the current message routes.

## Complexity Tracking

No constitution violations.
