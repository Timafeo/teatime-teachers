# Tasks: Public School Passthrough

**Input**: Design documents from `/specs/013-school-public-share/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Not requested. Validation is the browser cycle in [quickstart.md](./quickstart.md).

**Organization**: Tasks are grouped by user story. Shared schema, name rules, heartbeat name delivery, image runtime, and the public hostname are foundational. User Story 1 is the admin naming MVP. Later stories add public passthrough, health pause, and rename or withdraw.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Web app: `apps/web/src/`
- Database: `packages/db/sql/`, `packages/db/src/schema.ts`
- Deploy: `deploy/`, `Dockerfile`, `deploy/Caddyfile`, `deploy/entrypoint.sh`
- Paths match [plan.md](./plan.md)

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the share-runtime homes named in the plan without changing teacher tools

- [X] T001 Create `deploy/share/` with placeholder files `deploy/share/gateway.ts`, `deploy/share/tunnel-client.ts`, `deploy/share/rewrite-basepath.ts`, and `deploy/share/package.json` so the share gateway, tunnel client, and prefix rewrite have a home before story work fills them
- [X] T002 [P] Confirm `package.json` gains no new teacher-facing package, and that the tunnel will use the existing `ws` package already copied for egress in `Dockerfile`
- [X] T003 [P] Confirm `docker-compose.local.yml` stays unchanged so the remote school machine does not need a Compose edit; school-side sharing must ship inside the auto-updated `teatime` image

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Public-name storage, heartbeat delivery, image processes, and the school hostname. No story starts without them.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T004 Create `packages/db/sql/0020_public_school_share.sql` and add nullable unique `publicName` (`public_name`) to `localInstallations` in `packages/db/src/schema.ts`. Public name, when present, matches `^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$`. Input is trimmed and lowercased before that check. `RISS` becomes `riss`. Two installations cannot hold the same public name. Withdrawing a name sets it back to empty
- [X] T005 Implement public-name parse, uniqueness lookup, health-gated assignment checks, and derived serving state in `apps/web/src/lib/installations.ts`. A public name may be assigned only when the latest report is recent and application health is `healthy`. Recent means `receivedAt` is within the existing 5 minute missed-report window. Serving also requires a live tunnel. Named but paused keeps the stored name
- [X] T006 [P] Add `apps/web/src/lib/public-path.ts` with one helper that prefixes a root path with the current public name when the share listener is running, and adds nothing on the LAN listener
- [X] T007 Change `POST /api/installations/heartbeat` in `apps/web/src/app/api/installations/heartbeat/route.ts` so a successful report returns JSON `{ "publicName": "<lowercase-name-or-empty>" }` instead of an empty 204. Keep credential checks, secret-field rejection, and older-report ignore behaviour
- [X] T008 Update `deploy/reporter/index.ts` to read `publicName` from the heartbeat JSON, store it at `/var/lib/teatime/public-share.json` on the secrets volume, and treat a missing or empty name as unnamed
- [X] T009 Update `Dockerfile` to copy `deploy/share/` to `/opt/teatime/share`, copy the existing `ws` module for the tunnel, and produce a second standalone web copy whose `basePath` is the unique placeholder `/__ttshare__` under `/opt/teatime/web-share`
- [X] T010 Update `deploy/entrypoint.sh` so `DEPLOYMENT_MODE=central` starts the share gateway, and `DEPLOYMENT_MODE=local` starts the tunnel client and share helper beside the existing reporter. LAN health stays on `http://127.0.0.1:3000/api/health`. The share listener is not published on the LAN
- [X] T011 Point `school.teatimeteachers.com` in `deploy/Caddyfile` at the share gateway inside the central container, and leave `temp.teatimeteachers.com` reverse-proxying to `teatime:3000`. Do not publish the school LAN address

**Checkpoint**: Foundation ready - user story implementation can now begin

---

## Phase 3: User Story 1 - Share a healthy local school under a public name (Priority: P1) 🎯 MVP

**Goal**: A Teatime administrator can assign a public name such as RISS to a healthy checked-in installation and copy `school.teatimeteachers.com/riss`. Unhealthy, silent, duplicate, invalid, and non-admin attempts are refused.

**Independent Test**: With one local installation recently reporting as healthy, assign the name RISS and confirm the shareable address is shown. Try the same assignment for an installation that has not checked in, and for one that is not healthy, and confirm both are refused.

### Implementation for User Story 1

- [X] T012 [US1] Implement assign-name in `apps/web/src/lib/installations.ts`: trim and lowercase the input, require `^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$`, refuse assignment unless the latest report is recent and application health is `healthy`, and refuse a name already held by another installation
- [X] T013 [US1] Add `apps/web/src/app/api/admin/installations/share/route.ts` so only a signed-in `teatime_admin` on a central deployment can assign a public name. Signed-out visitors, teachers, and school managers are refused and no sharing change is made. Failed assignment redirects to `/admin/installations` with an error flag
- [X] T014 [US1] Extend `apps/web/src/app/admin/installations/page.tsx` with a public-name field, the stored lowercase name, and the shareable address `https://school.teatimeteachers.com/riss`. Use the sentences in [contracts/admin-share.md](./contracts/admin-share.md) for success and refusal
- [X] T015 [US1] After assignment, confirm the next heartbeat from `apps/web/src/app/api/installations/heartbeat/route.ts` returns the stored public name so the school image can learn `riss` without a Compose change

**Checkpoint**: User Story 1 is functional. An administrator can name a healthy installation and copy the public address. Public visitor passthrough is not required yet.

---

## Phase 4: User Story 2 - Open the local school through the public address (Priority: P1)

**Goal**: A visitor opens `https://school.teatimeteachers.com/riss` and uses the real local school copy. Pages, sign-in, and later actions stay on that public address. The central site forwards bytes and does not store school contents. LAN use keeps the existing local address.

**Independent Test**: After RISS is shared, open `school.teatimeteachers.com/riss` from a network outside the school, sign in with a school account that exists only on the local copy, and complete one ordinary signed-in action. Confirm the local copy recorded that use, that the visitor stayed on the shared public address, and that the central site did not keep the password, the page contents, or other school records from the visit.

### Implementation for User Story 2

- [X] T016 [US2] Implement placeholder rewrite in `deploy/share/rewrite-basepath.ts`: replace `/__ttshare__` with `/<public-name>` in the share copy's client bundles, manifests, and RSC payloads, and keep RSC length prefixes valid
- [X] T017 [US2] Start the share listener from `deploy/entrypoint.sh` and `deploy/reporter/index.ts` when `/var/lib/teatime/public-share.json` has a name. Bind it only inside the container, serve the rewritten share copy under `/<public-name>`, and leave the LAN server on port 3000 with no prefix
- [X] T018 [P] [US2] Apply `apps/web/src/lib/public-path.ts` to manual `fetch`, form `action`s, and `window.location` changes in `apps/web/src/app/login/login-form.tsx`, `apps/web/src/app/signup/signup-form.tsx`, `apps/web/src/app/school/setup/setup-form.tsx`, `apps/web/src/app/school/page.tsx`, `apps/web/src/app/school/domain-form.tsx`, `apps/web/src/app/school/member-tags.tsx`, `apps/web/src/app/keys/key-manager.tsx`, `apps/web/src/app/keys/password-form.tsx`, `apps/web/src/lib/browser-unlock.ts`, `apps/web/src/lib/grading-records.ts`, `apps/web/src/lib/school-models.ts`, `apps/web/src/lib/live-voice.ts`, `apps/web/src/app/tools/ai-grading/grading-form.tsx`, `apps/web/src/components/create-tool-modal.tsx`, `apps/web/src/components/key-dock.tsx`, `apps/web/src/app/tools/mine/designer.tsx`, `apps/web/src/app/tools/mine/[toolId]/tool-runner.tsx`, `apps/web/src/app/chat/[conversationId]/chat-thread.tsx`, and `apps/web/src/app/chat/chat-frame.tsx`
- [X] T019 [US2] Set the share-listener session cookie `Path` in `apps/web/src/lib/session.ts` to `/<public-name>` when a public name is active, and keep LAN cookies on `Path=/`. Keep `APP_ORIGIN` as the LAN `http://` address so LAN sign-in still works
- [X] T020 [US2] Implement the school tunnel client in `deploy/share/tunnel-client.ts`: connect outbound to the central site with the installation identity and credential, forward accepted visits to the share listener, reconnect after failure, and open no public inbound port
- [X] T021 [US2] Implement tunnel accept and byte forwarding in `deploy/share/gateway.ts`: accept a connection only on a central deployment when the installation exists, is not revoked, and the credential matches; a second connection from the same installation replaces the first; forward request and response bytes; do not write bodies, passwords, keys, cookies, or school records to the database or logs
- [X] T022 [US2] Make the share gateway in `deploy/share/gateway.ts` serve `https://school.teatimeteachers.com/<name>` by looking up the lowercase first path segment, requiring a live tunnel, and copying the visit to that installation. Keep later pages, assets, form posts, and sign-in under `/<name>/`. Do not rebuild school pages or add a second central sign-in
- [X] T023 [US2] Return the plain pages from [contracts/public-share.md](./contracts/public-share.md) in `deploy/share/gateway.ts` when the hostname has no school name, or when the name is unknown. Do not serve central admin or teacher pages on `school.teatimeteachers.com`
- [X] T024 [US2] Confirm LAN teachers can still open the existing local address after sharing, and that sharing does not publish that LAN address, by leaving `docker-compose.local.yml` bind addresses unchanged

**Checkpoint**: User Stories 1 and 2 both work. A named healthy school can be opened from outside the school at the shared path.

---

## Phase 5: User Story 3 - Stop public access when the school copy is no longer healthy (Priority: P1)

**Goal**: If the named school loses recent contact, becomes unhealthy, or loses the tunnel, the public address stops serving and the visitor is told the school is not available. The assigned name remains. When health, contact, and the tunnel return, the same name serves again.

**Independent Test**: Share RISS, confirm the public address works, then stop the local application or interrupt its reports. Confirm the public address no longer serves the school copy. Restore health and recent contact, and confirm the same address serves the school copy again.

### Implementation for User Story 3

- [X] T025 [US3] Gate public serving in `deploy/share/gateway.ts` and `apps/web/src/lib/installations.ts`: serve only while the name is assigned, the latest report is recent within 5 minutes, application health is `healthy`, and the tunnel is connected. Otherwise show that the school is not available
- [X] T026 [US3] Keep the stored public name in `apps/web/src/lib/installations.ts` when serving pauses. Resume the same name with no second assignment when health, recent contact, and the tunnel are all back
- [X] T027 [US3] Show assigned-but-paused state on `apps/web/src/app/admin/installations/page.tsx`, including whether the cause is no recent contact, unhealthy application, or no live public path, using the sentences in [contracts/admin-share.md](./contracts/admin-share.md)
- [X] T028 [US3] Treat a dropped tunnel in `deploy/share/gateway.ts` as paused serving even if the last heartbeat was healthy, and treat school reconnect as eligible to serve again if the health gate still passes

**Checkpoint**: Named sharing pauses and resumes with health and contact. The public name is not cleared by a temporary failure.

---

## Phase 6: User Story 4 - Change or withdraw a public school name (Priority: P2)

**Goal**: The administrator can withdraw a public name or replace it with another unused valid name. The old address stops serving. Local data, local address, and installation identity stay unchanged.

**Independent Test**: Share RISS, confirm the address works, withdraw the name, and confirm the address no longer serves the school. Assign a new name and confirm only the new address serves that installation.

### Implementation for User Story 4

- [X] T029 [US4] Implement withdraw and rename in `apps/web/src/lib/installations.ts`. Withdraw sets the public name back to empty. Rename replaces it only if the new name is unused and matches `^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$` after trim and lowercase
- [X] T030 [US4] Extend `apps/web/src/app/api/admin/installations/share/route.ts` so only a signed-in `teatime_admin` can withdraw or rename. Signed-out visitors, teachers, and school managers are refused
- [X] T031 [US4] Add withdraw and rename controls to `apps/web/src/app/admin/installations/page.tsx`, including the withdrawn sentence from [contracts/admin-share.md](./contracts/admin-share.md)
- [X] T032 [US4] After withdraw or rename, return the new public name or empty name from `apps/web/src/app/api/installations/heartbeat/route.ts`, and make `deploy/reporter/index.ts` stop or restart the share listener in `deploy/share/rewrite-basepath.ts` so the old path no longer serves
- [X] T033 [US4] Confirm withdraw or rename does not change installation identity, LAN address, or school data in `apps/web/src/lib/installations.ts` and the school secrets volume

**Checkpoint**: All user stories are independently functional. A mistaken name can be withdrawn or replaced.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: DNS, deploy, privacy limits, and the full browser cycle

- [X] T034 [P] Document in `specs/013-school-public-share/quickstart.md` that DNS for `school.teatimeteachers.com` must point at the existing VPS before Caddy can obtain a certificate
- [X] T035 Confirm `.github/workflows/deploy.yml` still rebuilds the public Compose stack so the updated `deploy/Caddyfile` and share gateway reach the VPS, and that the school image publish still carries `deploy/share/`
- [X] T036 Confirm gateway and tunnel logs in `deploy/share/gateway.ts` and `deploy/share/tunnel-client.ts` record only installation identity, connect, disconnect, and HTTP status
- [X] T037 Confirm the school copy still has billing off, no Stripe secret, personal keys in the browser, and school keys on egress after the share listener is added in `deploy/entrypoint.sh`
- [ ] T038 Run the full browser cycle in `specs/013-school-public-share/quickstart.md`, including admin naming, outside-school sign-in under `/riss`, LAN sign-in, pause, restore, and withdraw

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3+)**: All depend on Foundational phase completion
  - User Story 1 can start after Foundational
  - User Story 2 needs User Story 1 naming, because a visitor path requires an assigned name
  - User Story 3 needs User Story 2 serving, because pause is tested against a working public address
  - User Story 4 needs User Story 1 naming, and is easiest after User Story 2 so the old address can be opened
- **Polish (Final Phase)**: Depends on all desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: After Foundational. No dependency on later stories
- **User Story 2 (P1)**: After User Story 1. Needs an assigned name to open `/riss`
- **User Story 3 (P1)**: After User Story 2. Needs a serving public address to pause and restore
- **User Story 4 (P2)**: After User Story 1. Withdraw and rename reuse the same admin gate and heartbeat name delivery

### Within Each User Story

- Schema and helpers before routes
- Routes before admin UI
- Share listener before tunnel forwarding
- Core implementation before the browser check
- Story complete before moving to the next priority

### Parallel Opportunities

- T002 and T003 can run in parallel after T001
- T006 can run in parallel with T004 and T005
- T018 can start once T006 exists, in parallel with T016 and T017
- After Foundational, User Story 1 is sequential admin work
- User Story 4 can be prepared after User Story 1, but the independent withdraw test is clearer after User Story 2

---

## Parallel Example: User Story 2

```bash
# After the share copy and name file exist:
Task: "Implement placeholder rewrite in deploy/share/rewrite-basepath.ts"
Task: "Apply apps/web/src/lib/public-path.ts to manual fetch, form actions, and window.location changes"

# Tunnel ends can be built together after the gateway and client homes exist:
Task: "Implement the school tunnel client in deploy/share/tunnel-client.ts"
Task: "Implement tunnel accept and byte forwarding in deploy/share/gateway.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Assign RISS on a healthy installation and confirm the shareable address is shown; refuse unhealthy or non-admin attempts
5. Deploy the admin naming slice if ready

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add User Story 1 → Test naming independently → Deploy/Demo (MVP)
3. Add User Story 2 → Open `/riss` from outside the school → Deploy/Demo
4. Add User Story 3 → Pause and restore the same address → Deploy/Demo
5. Add User Story 4 → Withdraw or rename → Deploy/Demo
6. Run the full [quickstart.md](./quickstart.md) cycle

### Parallel Team Strategy

With multiple developers:

1. Team completes Setup + Foundational together
2. Once Foundational is done:
   - Developer A: User Story 1 admin naming
   - Developer B: share rewrite, path helper, and tunnel client for User Story 2
3. User Story 2 gateway work joins after naming exists
4. User Stories 3 and 4 follow the serving path

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Do not commit `deploy/local.env`
- Do not require a school Compose change
- Verify the public visit in a browser before calling User Story 2 done
- Stop at any checkpoint to validate the story independently
