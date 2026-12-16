# Implementation Plan: Publish Teacher Apps

**Branch**: `010-publish-teacher-apps` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/010-publish-teacher-apps/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

A paid school on the hosted product, or any school on a school-run copy, can describe a page and publish it on a second website. The teacher website never serves the page. Visitors call one helper, `ask`, which returns one shape: answered or not, the fields the page asked for, and a plain reason when it is not. The school side answers with the school key through the existing egress `/complete` call. A personal key may help the teacher draft on their own screen and is never stored in the page or used for a visitor. Ending the paid account stops serving those addresses. It does not delete them. A school-run copy does not consult payment. Drag-and-drop HTML, CSS, and JS is a second slice on the same host, the same payment rule, and the same helper.

## Technical Context

**Language/Version**: TypeScript on Node.js and Next.js 15.5 (App Router, React 19). The egress worker stays the existing small Node HTTP server.

**Primary Dependencies**: The web server already calls egress. `@teatime/client-ai` remains the browser path when the teacher designs with a personal key. No new provider SDK. Egress does not import the web app.

**Storage**: Postgres. New tables in `packages/db/sql/0015_published_pages.sql` for the page, its class, the monthly allowance count, and kept visitor exchanges. The page source is a text column. Uploaded files are a second-slice table in the same migration so the helper does not change later. Usage rows use the existing `usage_events` columns and do not gain the visitor's words or the answer.

**Testing**: No project test runner. Validation is the browser guide in [quickstart.md](./quickstart.md).

**Target Platform**: One container from `docker-compose.school.yml`. The teacher site is published on port 3000. Postgres listens on `127.0.0.1` inside the container and is not published. Egress listens on `127.0.0.1:3001` inside the container and is not published. Local development can still use the teacher site at `http://localhost:3000` and egress at `http://localhost:3001` on the host. When published pages are built, this same container publishes port 3002 to the same web process. The public deployment is that one container on one machine, with a second site name that is not a subdomain of the teacher site.

**Project Type**: Web application plus the existing egress worker. Teacher pages, published-host routes, and one school call to egress change. Chat and packaged classroom tools do not.

**Performance Goals**: One visitor question is one egress `/complete` call. No throughput target. A page source larger than 500,000 characters is refused.

**Constraints**: A personal key never leaves the browser. A school key never reaches the browser, a published page, an error, a usage row, or a log. `ask` ignores a key, a purpose, and a power level in the body. The page address identifies the page. The saved purpose and level stay on the server. The teacher session cookie stays host-only and is not a visitor credential. Published responses do not connect to the teacher origin. A page cannot use a stronger level than the teacher chose. Usage does not store prompt or answer text. Student work is stored only when the teacher has explicitly chosen to keep it.

**Scale/Scope**: First slice: describe, revise, preview, publish, withdraw, class code, `ask`, allowance, and closing addresses when the hosted school plan is not active. Second slice: drag-and-drop HTML, CSS, and JS on that same host and helper. No Stripe checkout. No student accounts. No content-approval queue.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Pre-research | Post-design |
| --- | --- | --- |
| I. Plain language, and student work stays unsaved unless the teacher saves it | Pass. Unpaid hosting, a closed page, a missing key, and a used-up allowance are plain sentences. Visitor words are kept only when the teacher chooses that for the page. | Pass. [contracts/published-pages.md](./contracts/published-pages.md) returns `reason` as a sentence. Exchanges are written only when `keepWork` is true. |
| II. A personal key never leaves the browser | Pass. Design on a personal key stays in the browser. The save body is the page source. Visitor `ask` is a school call. Bodies that contain `apiKey`, `password`, `vaultSecret`, or `schoolKey` are rejected. | Pass. See [research.md](./research.md). The published helper script contains no key. |
| III. A school key never reaches a teacher device, and only egress can hold it | Pass. The web server loads the saved purpose and asks egress `/complete`. The browser receives the reply shape. | Pass. Egress still receives the messages from the web server. It does not receive a key from the published page. |
| IV. Capability, power level, quiet step-down, consent, quiet model disclosure, real files | Pass. The teacher picks one level for the page. `ask` cannot raise it. If nothing at that level or below can answer, the teacher is told before publish, without a model name. The quiet info control is on an answered reply. | Pass. The contract has no model name in the sentence. `model` is a separate quiet field. |
| V. Same app, no Firebase, Postgres stays private | Pass. One web process and the existing egress process. Postgres stays unpublished on the public network. No Firebase. A school-run copy does not gain a Stripe secret. | Pass. One SQL file. No Stripe checkout and no Stripe secret. |
| Feature boundary: Area 3 is empty until its brief, and inventing Area 3 tools is non-compliant until an amendment names the area | Exception, recorded below. This specification is that brief. The owner asked for this plan. Design artifacts are in scope. Implementation is not authorized until the constitution names published teacher apps as the third area. | Exception stands. The contracts do not widen principles I through V. They do not authorize building before the amendment. |

No principle I through V failed. This feature does not use the live-voice exception.

## Project Structure

### Documentation (this feature)

```text
specs/010-publish-teacher-apps/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── published-pages.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/db/sql/0015_published_pages.sql
apps/web/src/lib/published-pages.ts          # host check, allowance, school-plan gate, ask call
apps/web/src/app/pages/page.tsx              # teacher list, paid-or-school-run gate, plain refusal
apps/web/src/app/pages/[pageId]/page.tsx     # describe, revise, preview link, publish
apps/web/src/app/api/pages/route.ts          # create and save source; reject secrets
apps/web/src/app/api/pages/[pageId]/route.ts # publish, withdraw, class link, keep-work
apps/web/src/app/p/[publicId]/route.ts       # published host only; teacher host returns 404
apps/web/src/app/p/[publicId]/ask/route.ts   # published host only; page id is the address
apps/web/src/app/ask.js/route.ts             # the one helper script
```

The second slice adds `apps/web/src/app/api/pages/[pageId]/files/route.ts` and serves those files from the published host. It does not add a second helper.

**Structure Decision**: The same Next process serves both websites. The request host decides whether a route may return page source. Egress stays a single-prompt caller. `tasks.md` is a later tasks pass, not this plan.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected |
| --- | --- | --- |
| Area 3 is still empty in the constitution. This plan designs that area before the amendment. | The owner asked for the plan on 2026-12-15, and this specification is the brief for the area. Principles I through V still hold: the personal key stays in the browser, the school key stays in egress, and payment reuses the existing school plan instead of a new checkout. | Waiting to write the design would leave the agreed payment rule, the closed-page rule, and the `ask` shape only in conversation. Implementation still waits until the constitution names the area. |
