# Implementation Plan: School Chat Pictures and Files

**Branch**: `004-school-chat-media` | **Date**: 2026-11-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-school-chat-media/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

A teacher who has selected the school's OpenAI key can ask chat for a picture, a real file, or both along with a written reply. The school key stays on the server. Egress opens it only long enough to call OpenAI, the same way it already streams a written reply. The chat page keeps the existing power-level question, the quiet info control, and the way a conversation stores a picture or a file. A school Grok key still cannot make either, and the report-card tool and My Tools stay written-only.

## Technical Context

**Language/Version**: TypeScript on Node.js and Next.js 15.5 (App Router, React 19). The egress worker is the existing small Node HTTP server.

**Primary Dependencies**: `@teatime/client-ai` for the orchestrator shape, power-level choice, and capability map. `@teatime/db` for the existing message parts, school connection, failure streak, and usage rows. No new provider SDK. Egress does not import the web app or the browser client.

**Storage**: Postgres tables that already exist. Pictures and files are message parts, as they are for a personal chat. Usage rows use `usage_events`. No new SQL file.

**Testing**: No project test runner. Validation is the browser guide in [quickstart.md](./quickstart.md).

**Target Platform**: Teacher and school manager in the browser at `http://localhost:3000`. Egress at `http://localhost:3001`, called by the web server and not used as a public teacher URL.

**Project Type**: Web application plus the existing egress worker. The chat page is `apps/web`. School picture and file calls are `apps/egress`.

**Performance Goals**: A written part can appear before the picture or file from the same send is finished. No throughput target. One picture is one provider call. One file is one provider call.

**Constraints**: The school key never reaches the browser, a page, an error, a usage row, or a log. Personal OpenAI chat is unchanged. Grok cannot make a picture or a file. The server does not raise the power level on its own. A file is a real file, not chat text renamed as a document. A data URL longer than 8 million characters, or a file over about 5.5 MB, fails in plain language.

**Scale/Scope**: One chat page. School OpenAI only. Three new web routes plus one streak route, and two egress operations. No billing, no new classroom tool, and no model re-sorter.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Pre-research | Post-design |
| --- | --- | --- |
| I. Plain language, and student work stays unsaved unless the teacher saves it | Pass. Errors and the Grok refusal use the sentences in the spec. Chat conversations are already kept. Report-card and My Tools results stay unsaved. | Pass. The consent question is the one chat already shows. No new classroom tool is invented. |
| II. A personal key never leaves the browser | Pass. Personal OpenAI chat still calls the provider from the browser. New routes reject `apiKey`, `password`, `vaultSecret`, and `schoolKey`. | Pass. See [contracts/org-chat.md](./contracts/org-chat.md). Personal chat does not call the new routes. |
| III. A school key never reaches a teacher device, and only egress can hold it | Pass. Picture and file calls are made by egress, which already holds the seal secret. The web server forwards ciphertext and returns only the picture or file. | Pass. See [research.md](./research.md). Egress does not log the key. Errors have key-shaped text removed. |
| IV. Capability, power level, quiet step-down, consent, quiet model disclosure, real files | Pass. The chat page reuses the personal power rules. A stronger level still needs the existing question. The info control stays quiet. A document is produced as a real file. | Pass. The server picks the model from the posted level and refuses when that level cannot do the part. It does not step up by itself. |
| V. Same app, no Firebase, Postgres stays private | Pass. No new service and no new public database port. Billing is not added. | Pass. No SQL file and no Stripe secret. |

No gate failed.

## Project Structure

### Documentation (this feature)

```text
specs/004-school-chat-media/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── org-chat.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/egress/src/index.ts                 # open the school key for one picture or one file

apps/web/src/
├── app/api/org/models/route.ts          # model ids only
├── app/api/org/chat/decide/route.ts     # orchestrator through egress
├── app/api/org/chat/image/route.ts
├── app/api/org/chat/file/route.ts
├── app/api/org/chat/streak/route.ts     # one outcome for a mixed send
├── app/api/org/complete/route.ts        # written part; media-word refusal removed
├── app/chat/[conversationId]/chat-thread.tsx
└── lib/egress.ts                        # existing caller used by the new routes
```

**Structure Decision**: The chat page keeps the personal OpenAI path. A school OpenAI send uses the new routes. Egress grows two operations next to the written stream and does not take on a new package. Message parts and usage rows stay on the tables in [data-model.md](./data-model.md).

## Complexity Tracking

None. The school key remains inside egress, and no new service is added.

## Post-design notes

- Research choices are recorded in [research.md](./research.md). The orchestrator, picture, and file calls run through egress. The consent question stays in the chat page.
- The failure streak changes once per school send. A text-only send still uses `/api/org/complete`. A mixed send marks each part `countStreak: false` and posts one outcome to `/api/org/chat/streak`.
- `/speckit-tasks` is the next step. This command does not write `tasks.md`.
