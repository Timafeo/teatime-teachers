# Implementation Plan: AI Powered Grading

**Branch**: `011-ai-powered-grading` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/011-ai-powered-grading/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

AI Powered Grading is a new classroom tool. The teacher adds a mark-scheme PDF. One provider call reads that file and returns a blank sheet of questions, parts, and maximum marks. The sheet stays on the device with the PDF and is sent again, still blank, with each marking pass. The teacher sets the pass count from 1 to 5, adds one student PDF, and the passes run one after another. Each pass is a fresh call with both PDFs and the blank sheet. A reply is kept only when it is that sheet filled in. The review compares the awarded numbers, shows each justification, and lets the teacher choose a pass where the numbers differ. The page then downloads a real Word document of the selected marks. A personal key calls the provider from the browser. A school key uses one new route per call, and the school key stays on egress.

## Technical Context

**Language/Version**: TypeScript on Node.js and Next.js 15.5 (App Router, React 19). The egress worker stays the existing small Node HTTP server.

**Primary Dependencies**: `@teatime/client-ai` for the power-level choice, the file capability, and the browser call that uploads PDF bytes. The web server already calls egress for a school key. No new provider SDK and no new document package. Egress does not import the web app.

**Storage**: Postgres, unchanged. No new table and no new column. The visit is one IndexedDB record on the device, plus a sessionStorage marker so a refresh can find it. Usage rows use the existing `usage_events` columns and do not gain papers, sheets, or marks.

**Testing**: No project test runner. Validation is the browser guide in [quickstart.md](./quickstart.md).

**Target Platform**: A signed-in teacher in the browser at `http://localhost:3000`. Egress at `http://localhost:3001`, called by the web server and not used as a public teacher URL.

**Project Type**: Web application plus the existing egress worker. One new tool page, one school route, and one egress operation. Chat and the text workflow runner do not change.

**Performance Goals**: One reading of a mark scheme, then one provider call per pass, one after another. A personal run makes no request to Teatime that carries a PDF, a sheet, or a mark. No throughput target. The pass count is at most 5.

**Constraints**: A personal key never leaves the browser. A school key never reaches the browser, a page, an error, a usage row, or a log. The school route rejects a body that brings replacement wording or a secret. A marking request whose sheet is not blank is refused before the provider is called. Student work and passes stay on the device for the visit and are cleared on leaving, signing out, or a different teacher. A reply is kept only when it matches the locked sheet. The Word document is built on the device from the selection. The teacher picks one power level. Reading a PDF uses the file capability, steps down quietly, and asks before a stronger level. A failed school provider call moves the failure streak by one. A reply the page does not keep, a stop, a refusal, or a declined stronger level does not.

**Scale/Scope**: One tool, `ai-grading`, on the classroom list. One page, one sheet checker, one visit store, one document builder, one school route, and one egress operation. The usage route learns this tool id. No billing change, no chat change, and no change to Work Feedback, Exam Builder, or the report card.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Pre-research | Post-design |
| --- | --- | --- |
| I. Plain language, and student work stays unsaved unless the teacher saves it | Pass. Notices and refusals are short sentences. The mark scheme, the script, and the passes stay on the device for the visit. The downloaded document is the teacher's copy. | Pass. The sentences are listed in [contracts/grading.md](./contracts/grading.md). [data-model.md](./data-model.md) stores the visit in the browser and adds no table for the script. |
| II. A personal key never leaves the browser | Pass. The reading and each pass call the provider from the browser. The usage note sends counts only. School and usage routes reject `apiKey`, `password`, `vaultSecret`, and `schoolKey`. | Pass. See [research.md](./research.md). The grade route never runs for a personal key. The usage route rejects a body that includes a paper or a sheet. |
| III. A school key never reaches a teacher device, and only egress can hold it | Pass. Each school call goes to a web route that asks egress to make one provider call. The browser receives the reply text and the model id. | Pass. Egress `/grade` opens the sealed key. It does not log the key, the PDFs, or the reply. The route does not store them. |
| IV. Capability, power level, quiet step-down, consent, quiet model disclosure, real files | Pass. The tool asks for the file capability. A weaker model is used quietly. A stronger level uses the existing attached-file question. Each kept pass uses the quiet info control. The Word document is a real `.docx` built from the selected marks, not chat text renamed as a file. | Pass. [contracts/grading.md](./contracts/grading.md) returns 409 before a provider call and does not step up by itself. The download has no route and no second model call. |
| V. Same app, no Firebase, Postgres stays private | Pass. No new service and no new public database port. Billing is not added. | Pass. No SQL file and no Stripe secret. |

No gate failed. This feature does not use the live-voice exception.

## Project Structure

### Documentation (this feature)

```text
specs/011-ai-powered-grading/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── grading.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/client-ai/src/openai.ts                 # personal call: upload the PDF bytes, return the reply text uncut

apps/egress/src/index.ts                         # POST /grade; school key; same upload; do not reuse /read

apps/web/src/
├── lib/tools.ts                                 # add ai-grading to the classroom list
├── lib/grading-sheet.ts                         # blank check, pass check, agreement, total
├── lib/grading-visit.ts                         # IndexedDB visit, refresh marker, clear on leave and sign-out
├── lib/grading-docx.ts                          # real .docx from the selection
├── lib/grading-copy.ts                          # sentences and the hidden wording for both keys
├── app/tools/ai-grading/page.tsx                # closed page, personal-only notice, salts, key choice
├── app/tools/ai-grading/grading-form.tsx        # the visit: read, passes, review, download
├── app/api/org/tools/grade/route.ts             # one school call; official wording; blank sheet required
└── app/api/org/tools/usage/route.ts             # accept toolId ai-grading; still reject papers and marks
```

**Structure Decision**: The sheet checker and the hidden wording live in the web app so the page and the school route share them. A personal call stays in the browser client. A school call is one new web route in front of one new egress operation, called again for each pass. The text workflow runner and `/api/org/tools/run` stay as they are. `tasks.md` is a later tasks pass, not this plan.

## Complexity Tracking

No constitution violations.
