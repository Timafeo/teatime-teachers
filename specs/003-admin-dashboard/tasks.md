---

description: "Task list for Admin Dashboard"
---

# Tasks: Admin Dashboard

**Input**: Design documents from `/specs/003-admin-dashboard/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Not requested. Validate in the browser with quickstart.md.

**Organization**: Tasks are grouped by user story so each story can be implemented and checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (for example US1, US2, US3)
- Setup, Foundational, and Polish tasks have no story label

## Path Conventions

- Schema: `packages/db/`
- Teacher, manager, and admin UI: `apps/web/src/`
- School key and organizational written runs: `apps/egress/src/index.ts`

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Stay inside the existing web app and egress worker

- [X] T001 Confirm the feature stays in `apps/web`, `apps/egress`, and `packages/db` as listed in `specs/003-admin-dashboard/plan.md`, and add `EGRESS_AUTH` and `EGRESS_SEAL_SECRET` to `.env.example` without putting a real key there

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Privilege, one school, audit writes, and egress seal. Every story needs these.

**⚠️ CRITICAL**: No user story work starts until this phase is complete

- [X] T002 Add `packages/db/sql/0004_admin_dashboard.sql` and the matching Drizzle fields in `packages/db/src/schema.ts`. `users.privilege` is `teacher`, `school_manager`, or `teatime_admin`, default `teacher`. `users.key_choice` is `personal` or `organizational`, default `organizational`. `memberships.user_id` is unique. `memberships.subject` is optional trimmed text of 1 to 80 characters. `memberships.grade` is optional trimmed text of 1 to 40 characters. `organizations.org_key_fail_streak` is an integer default 0. Create `admin_actions`, `organizational_tools`, and `tool_assignments` with the constraints in `specs/003-admin-dashboard/data-model.md`
- [X] T003 Add `apps/web/src/lib/account-access.ts` to load the signed-in account's privilege, school, effective key choice, and whether organizational mode is available. Effective organizational mode requires stored choice `organizational`, a school connection with custody `school`, and a `school_plan` subscription whose status is `active`
- [X] T004 Add `apps/web/src/lib/audit.ts` to insert one `admin_actions` row. `target_label` is 1 to 160 characters. `before_value` and `after_value` are at most 80 characters. The insert has no parameter for a key, a prompt, or a reply

**Checkpoint**: Schema and access helpers exist. User stories can start.

---

## Phase 3: User Story 1 - See users and their privileges (Priority: P1) 🎯 MVP

**Goal**: A Teatime admin sees every account and can change a privilege. No key is on the page.

**Independent Test**: Open `/admin` as a Teatime admin, see every account with Teacher, School manager, or Teatime admin, change one privilege, and confirm the page has no key. A teacher is redirected away.

### Implementation for User Story 1

- [X] T005 [US1] Build `apps/web/src/app/admin/page.tsx` to the admin list contract in `specs/003-admin-dashboard/contracts/dashboards.md`. Show email, display name, privilege words, and school name or "No school." Changing privilege posts to `apps/web/src/app/api/admin/privilege/route.ts`, which allows only `teacher`, `school_manager`, and `teatime_admin`, requires a school name of 2 to 80 characters when creating a school manager with no school, and writes `privilege_change`
- [X] T006 [US1] In `apps/web/src/app/layout.tsx`, show Admin only when privilege is `teatime_admin`. Redirect everyone else from `/admin` to `/dashboard`

**Checkpoint**: The account list works on its own.

---

## Phase 4: User Story 2 - One key choice for every tool (Priority: P1)

**Goal**: Personal or organizational is one account setting, shown on chat and the report-card tool.

**Independent Test**: Switch to Personal on the report-card tool, open chat, and see Personal already selected. Switch back on chat and see the report-card tool follow.

### Implementation for User Story 2

- [X] T007 [US2] Add `apps/web/src/components/key-choice.tsx` and `apps/web/src/app/api/account/key-choice/route.ts` to the contract in `specs/003-admin-dashboard/contracts/key-choice.md`. Reject a body that contains `apiKey`, `password`, `vaultSecret`, or `schoolKey`
- [X] T008 [US2] Show the key choice on `apps/web/src/app/tools/report-card/comment-form.tsx` and `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`. Personal runs stay on the browser path

**Checkpoint**: The switch follows across both tools.

---

## Phase 5: User Story 3 - Flag a failing organizational key (Priority: P1)

**Goal**: A school manager replaces the key and sees a flag after three organizational failures in a row.

**Independent Test**: Two failures show no flag. The third shows "The organizational key is failing." A success clears it. The key is never shown.

### Implementation for User Story 3

- [X] T009 [US3] Extend `apps/egress/src/index.ts` with `POST /seal` and `POST /complete`, both requiring `x-egress-auth`. `/seal` returns ciphertext and nonce and does not log the key. `/complete` decrypts, calls OpenAI with the model id it was given, and returns text and model
- [X] T010 [US3] Add `apps/web/src/app/api/school/key/route.ts` and `apps/web/src/app/school/page.tsx`. Only a school manager of that school can replace the key. The server forwards `schoolKey` to egress, stores ciphertext and nonce on the school connection, and writes `key_rotation` with target "rotated" and the school name. The response does not contain the key
- [X] T011 [US3] Add `apps/web/src/app/api/org/complete/route.ts` per `specs/003-admin-dashboard/contracts/org-run.md`. Prompt max 12000 characters. A picture or file request is refused without changing the streak. Provider failure increments `org_key_fail_streak`. Success sets it to 0. The school page shows the flag at 3 or more
- [X] T012 [US3] When the effective choice is organizational, `apps/web/src/app/tools/report-card/comment-form.tsx` and `apps/web/src/app/chat/[conversationId]/chat-thread.tsx` call `/api/org/complete` instead of opening the personal key

**Checkpoint**: Written organizational runs and the flag work.

---

## Phase 6: User Story 4 - Audit admin and manager actions (Priority: P2)

**Goal**: Privilege, membership, rotation, assignment, and access changes can be read later without secrets.

**Independent Test**: After those actions, `/admin/audit` shows time, actor, and target, and no key or prompt.

### Implementation for User Story 4

- [X] T013 [US4] Build `apps/web/src/app/admin/audit/page.tsx` for a Teatime admin. Newest first. Plain action words. No key column
- [X] T014 [US4] On `apps/web/src/app/school/page.tsx`, add and remove teachers by email and edit subject (1 to 80) and grade (1 to 40). Write `membership_change` or `role_assignment`. Refuse an account that already has a school

**Checkpoint**: The trail and the school roster work.

---

## Phase 7: User Story 5 - Assign a tool inside one school (Priority: P2)

**Goal**: A named organizational tool can be limited to a subject, a grade, or both.

**Independent Test**: Assign to science and 7. A grade 7 science teacher sees it. A grade 8 teacher at the same school does not. The tool page says it has no form yet.

### Implementation for User Story 5

- [X] T015 [US5] Build `apps/web/src/app/admin/tools/page.tsx` and `apps/web/src/app/api/admin/tools/route.ts`. Tool name is 2 to 80 characters. Assignment subject and grade use the membership limits. Both blank means the whole school. Write `tool_assignment`
- [X] T016 [US5] List matching tools on `apps/web/src/app/dashboard/page.tsx` and add `apps/web/src/app/tools/org/[toolId]/page.tsx` with the sentence "This tool does not have a form yet." Hide tools that do not match the teacher's subject and grade

**Checkpoint**: Assignment is visible only to the matching teachers.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Access gate and the quickstart path

- [X] T017 Add the school access control on `apps/web/src/app/admin/page.tsx` so a Teatime admin can set `school_plan` status to `active` or `paused`, writing `access_change`, with no Stripe call
- [X] T018 Apply `packages/db/sql/0004_admin_dashboard.sql` to the local database and run the browser checks in `specs/003-admin-dashboard/quickstart.md` that do not require a rejected provider key

---

## Dependencies & Execution Order

### Phase Dependencies

- Setup first, then Foundational, then stories in order. US2 can be shown before US3, and the organizational run in US3 depends on the key choice from US2.
- US4 uses the audit helper from Foundational and the school page from US3.
- US5 uses the admin gate from US1.

### User Story Dependencies

- **User Story 1**: After Foundational. No other story required.
- **User Story 2**: After Foundational. Does not require the admin list.
- **User Story 3**: After US2's control, because organizational runs read the effective choice.
- **User Story 4**: After the school page exists.
- **User Story 5**: After the admin gate exists.

### Parallel Opportunities

- T005 and T007 touch different files and can be written together after Foundational.
- T013 and T015 can be written together after the admin gate exists.

---

## Parallel Example: User Story 1 and User Story 2

```bash
Task: "Build apps/web/src/app/admin/page.tsx"
Task: "Add apps/web/src/components/key-choice.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Finish Setup and Foundational.
2. Ship the admin list and the privilege change.
3. Check that a teacher cannot open it and that no key is rendered.

### Incremental Delivery

1. Admin list.
2. Shared key choice on both tools.
3. School key, written organizational runs, and the failure flag.
4. Audit and roster.
5. Named tool assignment.

---

## Notes

- Do not build the Area 3 designer, payment checkout, or the model re-sorter.
- Do not return connection ciphertext to the browser.
- Personal chat and report-card runs stay in the browser.
