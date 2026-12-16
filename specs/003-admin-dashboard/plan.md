# Implementation Plan: Admin Dashboard

**Branch**: `003-admin-dashboard` | **Date**: 2026-11-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/003-admin-dashboard/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

A Teatime admin sees every account and its one privilege, and can change that privilege, without a key ever appearing. A school manager sees only their school: members, the subject and grade of each teacher, a flag after three organizational-key failures in a row, and a way to replace that key. The replacement is sealed by the egress worker and is never shown again. Every tool shows one account-wide choice of personal or organizational. Personal runs stay in the browser. Organizational written runs go to egress, which is the only process that can open the school key. An admin can name an organizational tool and assign it to a whole school, a subject, a grade, or a subject within a grade. Private teacher tools are not in that list. The custom-tool designer, payment checkout, and the model re-sorter are not part of this build.

## Technical Context

**Language/Version**: TypeScript on Node 22 and Next.js 15.5 (App Router, React 19). The egress worker is a small Node HTTP server.

**Primary Dependencies**: Existing `@teatime/db` (Drizzle, Postgres) and `@teatime/client-ai` for personal runs only. No Stripe SDK. No new provider SDK in the browser.

**Storage**: Postgres. New columns on `users`, `memberships`, and `organizations`. New tables for audit records, organizational tools, and assignments. School key ciphertext lives on the existing `connections` row with custody `school`. The raw key is not stored. The shared key choice is a column on the user so every tool and every browser follows it. Power levels stay in this browser.

**Testing**: No project test runner. Validation is the browser guide in [quickstart.md](./quickstart.md).

**Target Platform**: Teacher, school manager, and Teatime admin in the browser at `http://localhost:3000`. Egress at `http://localhost:3001`, reachable by the web server and not used as a public teacher URL.

**Project Type**: Web application plus the existing egress worker. UI in `apps/web`. School-key sealing and organizational written runs in `apps/egress`.

**Performance Goals**: The account list and the school page render on one load. One organizational written run is one egress call. No throughput target.

**Constraints**: Personal keys still never leave the browser, and routes that already reject `apiKey`, `password`, and `vaultSecret` keep rejecting them. The school-key replacement is the one request that carries a key, and only long enough for egress to seal it. Audit rows and the failure flag contain no key, prompt, or reply. A teacher belongs to at most one school. Organizational mode is offered only when that school has a sealed key and an active access row. Pictures and files on the organizational key are not in this build. The designer in `specs/002-build-custom-tools` is not built.

**Scale/Scope**: Three privileges. Two dashboards. One shared key choice on chat and the report-card tool. One failure flag per school. Assignment of named organizational tools, which do not run yet.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Pre-research | Post-design |
| --- | --- | --- |
| I. Plain language, and student work stays unsaved unless the teacher saves it | Pass. Privilege names, the key choice, and the failure flag use the words in the spec. Report-card results stay unsaved. | Pass. The organizational tool page says it has no form yet. No sample Area 3 tool is created by itself. |
| II. A personal key never leaves the browser | Pass. Personal runs are unchanged. The shared choice does not upload the personal key. | Pass. `/api/account/key-choice` accepts only `personal` or `organizational`. Existing secret rejection stays on the other routes. |
| III. A school key never reaches a teacher device, and only egress can hold it | Pass, with one transit. The browser sends a replacement key once. The web server forwards it to egress and stores only ciphertext. Egress alone has the seal secret. Billing checkout is not added. | Pass. See [research.md](./research.md). The sealed key is not returned by any page or route. Organizational calls leave from egress. |
| IV. Capability, power level, quiet step-down, consent, quiet model disclosure, real files | Pass for personal runs, which stay on the current path. | Pass. An organizational written run uses the teacher's saved level inside egress and returns the model only for the existing info control. Picture and file parts stay on the personal path and are refused in organizational mode with a plain sentence, not a fake file. |
| V. Same app, no Firebase, Postgres stays private | Pass. One more SQL file applied locally. Egress stays on the private port. | Pass. No public database port and no Stripe secret. |
| Feature boundary | Pass. Area 3 designer, the model re-sorter, and payment checkout are out. | Pass. A named organizational tool is a catalog row, not a designed form. |

No gate failed. The one-request transit of a replacement school key is recorded under Complexity Tracking. It is how a key reaches egress without the web server keeping a copy.

## Project Structure

### Documentation (this feature)

```text
specs/003-admin-dashboard/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── dashboards.md
│   ├── key-choice.md
│   └── org-run.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/db/
├── sql/0004_admin_dashboard.sql
└── src/schema.ts

apps/egress/src/index.ts          # seal a school key; run one written completion

apps/web/src/
├── app/layout.tsx                # Admin and School links for the matching privilege
├── app/admin/page.tsx            # every account, privilege, school access
├── app/admin/audit/page.tsx
├── app/admin/tools/page.tsx
├── app/school/page.tsx
├── app/tools/org/[toolId]/page.tsx
├── app/api/admin/
├── app/api/school/key/route.ts   # the only route that accepts a school key
├── app/api/account/key-choice/route.ts
├── app/api/org/complete/route.ts
├── components/key-choice.tsx
├── lib/account-access.ts
└── lib/audit.ts
```

**Structure Decision**: The dashboards live in the existing web app. School-key crypto and the organizational provider call live in egress so the Next process does not have the seal secret. Personal chat and report-card runs stay in the browser.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| The web server sees a school key in memory for one replacement request | Egress is the only process with the seal secret. The browser cannot seal the key itself, and the web server must not store the raw key. | Letting the browser keep the school key, or storing it so the Next server can decrypt it, breaks the rule that a school key never lives on a teacher device and that only egress can open it. |
