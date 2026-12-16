# Implementation Plan: Live Voice

**Branch**: `005-live-voice` | **Date**: 2026-11-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-live-voice/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

A teacher can start a live spoken session in chat, or on the report-card form and on a tool they already made, only when the selected power level has a live-voice model. The session is the provider's own: OpenAI GPT-Live over WebRTC from the browser for a personal key, and OpenAI's server WebSocket relayed by egress for a school key. Gemini Live is the same kind of session, and this product does not imitate it. Speak stays hidden when the selected level has no live model. The sound is not kept.

## Technical Context

**Language/Version**: TypeScript on Node.js and Next.js 15.5 (App Router, React 19). The egress worker is the existing small Node HTTP server.

**Primary Dependencies**: `@teatime/client-ai` for power level, the capability map, and the personal provider calls. `@teatime/db` for the existing chat messages, school connection, failure streak, and usage rows. No new provider SDK. Egress does not import the web app or the browser client.

**Storage**: Postgres tables that already exist. A spoken chat is stored as ordinary text messages. Form fields and the sound of a turn stay in the page only. Usage rows use `usage_events`. No new SQL file.

**Testing**: No project test runner. Validation is the browser guide in [quickstart.md](./quickstart.md).

**Target Platform**: Teacher in the browser at `http://localhost:3000`, with the microphone the browser already offers. Egress at `http://localhost:3001`. The web server calls egress as it does today. The browser may also open the voice ticket socket on egress, and no other egress route.

**Project Type**: Web application plus the existing egress worker. Chat, report card, and a saved custom tool live in `apps/web`. School listen and speak calls live in `apps/egress`.

**Performance Goals**: Audio and transcripts move continuously for the life of the session. Talking over the assistant stops the provider's reply. No throughput target.

**Constraints**: A personal key never reaches Teatime. A school key never reaches the browser, a page, an error, a usage row, or a log. The browser's school socket carries a one-time ticket, not the key. The sound is not stored. Voice is not offered below or above the selected power level. Whisper and text-to-speech are not a substitute. Grok stays without Speak until a live model exists on that key. The tool designer, the try page, and a school tool with no form are unchanged.

**Scale/Scope**: One chat control and one control on each in-scope form. One school session ticket route, one egress WebSocket, and the browser WebRTC session for a personal key. No billing, no Gemini provider, no new classroom tool, no voice picker, and no model re-sorter.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Pre-research | Post-design |
| --- | --- | --- |
| I. Plain language, and student work stays unsaved unless the teacher saves it | Pass. Microphone, missing-voice, and failure copy stay in plain sentences. A report-card comment and a custom-tool result stay on the page for this visit. Chat words are kept, as chat is kept today. | Pass. See [quickstart.md](./quickstart.md). No new save button and no new classroom tool. |
| II. A personal key never leaves the browser | Pass. Personal listen, reply, and speak calls go from the browser to the provider. New school routes reject `apiKey`, `password`, `vaultSecret`, and `schoolKey`. | Pass. See [contracts/org-voice.md](./contracts/org-voice.md). A personal turn does not call those routes. |
| III. A school key never reaches a teacher device, and only egress can hold it | Pass. Egress opens the school key on the provider WebSocket. The browser connects to egress with a one-time ticket. | Pass. See [research.md](./research.md). The ticket is not the key. The sound is not written to disk, the database, or the log. |
| IV. Capability, power level, quiet step-down, consent, quiet model disclosure | Pass with one exception, recorded below. Voice is offered only at the selected level. The quiet info control still names the live model on a finished reply. | Pass with the same exception. Egress refuses a live model that is not at the posted level. |
| V. Same app, no Firebase, Postgres stays private | Pass. No new service and no new public database port. Billing is not added. | Pass. No SQL file and no Stripe secret. |

No gate failed.

## Project Structure

### Documentation (this feature)

```text
specs/005-live-voice/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── org-voice.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/client-ai/src/capabilities.ts   # live-voice capability; realtime and gpt-live only
packages/client-ai/src/power-level.ts    # live models are not forced to Low
packages/client-ai/src/openai.ts         # personal WebRTC session to GPT-Live

apps/egress/src/index.ts                 # school WebSocket: provider session plus browser ticket

apps/web/src/
├── app/api/org/voice/session/route.ts   # check the teacher and return a one-time ticket
├── app/chat/[conversationId]/chat-thread.tsx
├── app/tools/report-card/comment-form.tsx
├── app/tools/mine/[toolId]/tool-runner.tsx
└── lib/school-media.ts                  # existing school-key guard reused by the ticket route
```

**Structure Decision**: A personal key opens OpenAI's WebRTC session from the browser. A school key opens OpenAI's documented server WebSocket inside egress, and the browser relays through a ticket socket on egress. Chat pictures and files stay on their current routes and are started from a finished transcript. Message text and usage rows stay on the tables in [data-model.md](./data-model.md).

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Principle IV quiet step-down and consent-to-step-up do not apply to showing Speak | The teacher asked that voice stay hidden unless the selected level itself has a live model | Using a weaker live model quietly, or asking to raise the level, would still offer voice at a level that has none |

## Post-design notes

- Research choices are recorded in [research.md](./research.md). The session is GPT-Live. A recording, transcription, and read-aloud pipeline is not built.
- Egress is reachable by the browser for the voice ticket socket only. The school key and the egress shared secret stay off that socket.
- One school live session changes the failure streak once.
- `/speckit-tasks` is the next step. This command does not write `tasks.md`.
