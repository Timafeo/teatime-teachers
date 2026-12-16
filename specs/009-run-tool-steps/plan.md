# Implementation Plan: Run Tool Steps

**Branch**: `009-run-tool-steps` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/009-run-tool-steps/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Every packaged classroom tool and every open custom tool carries a step list on the device. A list may be one step. A personal key follows the chosen path in the browser, one provider call after another, with no request to Teatime between steps. A school key sends the tool id, the answers, and the power level once. The web server loads its own copy, refuses a body that brings replacement wording, and follows the same path through egress. The list is a sequence of checks, progress notices, answer decisions, and writing steps. A writing step can name any earlier reply. A reply may also pick the next step from a closed set. A skipped step shows its own notice. A writing step may cap the teacher's level downward. The report card is the tool that uses both kinds of choice. EAL Adjuster, Assessment Generator, Content Generator, and a one-instruction custom tool stay a single visible step on the same runner. Chat keeps posting the teacher's own message to the existing complete route.

## Technical Context

**Language/Version**: TypeScript on Node.js and Next.js 15.5 (App Router, React 19). The egress worker stays the existing small Node HTTP server.

**Primary Dependencies**: `@teatime/client-ai` for the power-level choice and the browser chat call. The web server already calls egress for a school key. No new provider SDK. Egress does not import the web app.

**Storage**: Postgres, unchanged. No new table and no new column. A private reply lives in memory for the length of the run. Usage rows use the existing `usage_events` columns and do not gain step wording, answers, or replies.

**Testing**: No project test runner. Validation is the browser guide in [quickstart.md](./quickstart.md).

**Target Platform**: A signed-in teacher in the browser at `http://localhost:3000`. Egress at `http://localhost:3001`, called by the web server and not used as a public teacher URL.

**Project Type**: Web application plus the existing egress worker. The tool pages and two school routes change. Chat does not.

**Performance Goals**: A personal multi-step run makes one provider call per step and zero requests to Teatime between those calls. A school run is one submission from the device. No throughput target.

**Constraints**: A personal key never leaves the browser. A school key never reaches the browser, a page, an error, a usage row, or a log. The device does not send step wording on a school run. The form does not render hidden step wording. A private reply is not rendered, stored, or written into usage. Each step has a short notice that is safe to show. The teacher picks one power level. A step may cap that choice downward and cannot go stronger without the one-time consent. A failed school run moves the failure streak by one. A refusal, a missing answer, a skipped step, or a declined stronger level does not move it. A reply may choose a next step only from a closed set. A path cannot loop and cannot exceed eight writing calls.

**Scale/Scope**: Four packaged tools and the existing custom-tool runner. One shared step module, one school route for packaged tools, and a tighter custom-tool school route. The report card is the tool with a path choice. The other tools stay one step. No billing change, no chat change, and no spoken form filling.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Pre-research | Post-design |
| --- | --- | --- |
| I. Plain language, and student work stays unsaved unless the teacher saves it | Pass. The form stays a form. The private reply is not shown. Each step shows a short notice in plain language. The family comment stays on the page only. | Pass. [contracts/tool-steps.md](./contracts/tool-steps.md) returns step ids and the visible reply. The page supplies the notice text. A private reply is not returned. |
| II. A personal key never leaves the browser | Pass. Personal steps call the provider from the browser. The usage note after a personal run sends counts only. School routes reject `apiKey`, `password`, `vaultSecret`, and `schoolKey`. | Pass. See [research.md](./research.md). The shared step module holds wording, not keys. |
| III. A school key never reaches a teacher device, and only egress can hold it | Pass. The web server loads the steps and asks egress to make each provider call. The browser receives the visible stream. | Pass. Egress still receives one prompt per call from the web server. It does not receive a schema from the browser, and it does not log the key or the reply. |
| IV. Capability, power level, quiet step-down, consent, quiet model disclosure, real files | Pass. The teacher picks one level. A step ceiling can only make that call quieter. A stronger level is asked once, before any writing call, and only when nothing at or below the teacher's level can write. The info control stays on the visible result. | Pass. The server returns the existing increase response before any step runs. A quieter ceiling is not announced. |
| V. Same app, no Firebase, Postgres stays private | Pass. No new service and no new public database port. | Pass. No SQL file. No Stripe secret. |

No gate failed. This feature does not use the live-voice exception.

## Project Structure

### Documentation (this feature)

```text
specs/009-run-tool-steps/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── tool-steps.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/web/src/lib/tool-steps.ts                 # shared step lists and answer checks
apps/web/src/lib/run-tool-steps.ts             # school loop: load steps, call egress, stream the visible step
apps/web/src/app/api/org/tools/run/route.ts    # packaged tools on a school key
apps/web/src/app/api/tools/mine/run/route.ts   # custom tools load saved instructions; reject client wording
apps/web/src/components/classroom-writer.tsx   # personal loop, or one school submission
apps/web/src/app/tools/report-card/comment-form.tsx
apps/web/src/app/tools/eal-adjuster/eal-form.tsx
apps/web/src/app/tools/assessment-generator/assessment-form.tsx
apps/web/src/app/tools/content-generator/content-form.tsx
apps/web/src/app/tools/mine/[toolId]/tool-runner.tsx
```

**Structure Decision**: The step lists live in the web app, which both the page and the route handlers already import. Egress stays a single-prompt caller. Chat continues to use `/api/org/complete` because the teacher wrote that message. `tasks.md` is a later tasks pass, not this plan.

## Complexity Tracking

No constitution violations.
