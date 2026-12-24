# Implementation Plan: Public School Passthrough

**Branch**: `013-school-public-share` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/013-school-public-share/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

A Teatime administrator will assign a public name to a local installation that has already checked in and is healthy. Visitors will open `https://school.teatimeteachers.com/riss` and use the real school copy. The central site will forward the visit; it will not rebuild the school pages. For this test, HTTPS protects outsiders, and the central site must not store school contents. Complete unreadability comes later.

The school copy stays LAN-only. The auto-updated school image will open an outbound tunnel, learn the assigned name from heartbeat, and serve a prefix-aware copy of the same app to that tunnel. Caddy on the existing VPS will terminate `school.teatimeteachers.com` and hand those requests to a share gateway that enforces the name and health gate.

## Technical Context

**Language/Version**: TypeScript on Node.js 22, matching the existing web app, reporter, and school image. Caddy and Compose YAML cover the public hostname.

**Primary Dependencies**: Existing Next.js 15.5 app, existing school image, existing Caddy on the VPS, existing installation heartbeat. The tunnel uses the `ws` package already present for egress. No new teacher-facing framework.

**Storage**: Central Postgres gains nullable unique `public_name` on `local_installations` in `packages/db/sql/0020_public_school_share.sql`. Tunnel liveness stays in gateway memory. The school stores the assigned public name on the existing secrets volume. Visit bodies are not stored.

**Testing**: No project test runner. Validation is the browser cycle in [quickstart.md](./quickstart.md).

**Target Platform**: Public VPS currently serving `https://temp.teatimeteachers.com`, plus the new hostname `https://school.teatimeteachers.com`. School machine remains the existing remote Docker installation. Visitors may be outside the school network.

**Project Type**: Existing web application plus school container, extended with admin naming, a public share hostname, an outbound tunnel, and a prefix-aware local share listener.

**Performance Goals**: Heartbeats stay every 1 minute. Missed-report window stays 5 minutes. After health or contact fails, the public address stops serving within 5 minutes. After health, contact, and the tunnel return, the same name serves again without a second assignment. An administrator can assign a name and copy the address in under 2 minutes.

**Constraints**: Keep the path form `school.teatimeteachers.com/<name>`. Do not publish the school LAN address. Do not require a school Compose change. Do not store visit bodies. Do not add a second central sign-in. LAN use must keep the current local address. Testing privacy is transit protection plus no-store; the forwarding path may still read bytes. Later unreadability may change the address form. Constitution: personal keys stay in the browser; school keys stay on egress; billing stays off on the school copy.

**Scale/Scope**: First share is the one school copy already checking in. Names are unique, so more installations can be added later. No classroom-tool rewrite beyond the path helper needed for prefixed `fetch`, forms, and location changes.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Pre-research | Post-design |
| --- | --- | --- |
| I. Plain language, and student work stays unsaved unless the teacher saves it | Pass. Admin sharing copy is short operational sentences. School pages remain the school's own pages. | Pass. [contracts/admin-share.md](./contracts/admin-share.md) and [contracts/public-share.md](./contracts/public-share.md) list the visitor and admin sentences. |
| II. A personal key never leaves the browser | Pass with the testing limit already accepted in the spec. The share path must not add a central key field or store visit bodies. Personal provider calls still leave from the teacher's browser. | Pass. [contracts/public-share.md](./contracts/public-share.md) forbids storing keys. The later unreadability work remains out of scope. |
| III. A school key never reaches a teacher device, and a self-hosted run has billing off and no Stripe secret | Pass. School keys stay on the school egress worker. The school copy stays local mode with billing off. | Pass. [contracts/local-share-runtime.md](./contracts/local-share-runtime.md) keeps those local rules. |
| IV. Capability, power level, quiet step-down, consent, quiet model disclosure, real files | Pass. No model choice or file-generation change. | Pass. Teacher tools are unchanged except for prefixed paths on the share listener. |
| V. Same app, hosted or self-hosted, Compose, private Postgres, no Firebase | Pass. One application. Postgres stays unpublished. School LAN bind stays private. | Pass. Caddy publishes only the public hostnames. The tunnel is outbound from the school. |

No gate failed. This feature does not use the live-voice exception. The testing release's readable forwarding path is an accepted spec limit, not a new key-storage path.

## Project Structure

### Documentation (this feature)

```text
specs/013-school-public-share/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── admin-share.md
│   ├── public-share.md
│   ├── tunnel.md
│   └── local-share-runtime.md
└── tasks.md
```

### Source Code (repository root)

```text
deploy/Caddyfile                                 # add school.teatimeteachers.com to the share gateway
docker-compose.school.yml                        # central container stays; Caddy keeps 80/443
Dockerfile                                       # ship share web copy, tunnel client, share gateway
deploy/entrypoint.sh                             # start gateway on central; start tunnel/share helper on local
deploy/reporter/index.ts                         # read public name from heartbeat; keep tunnel informed
deploy/share/                                    # tunnel client, share gateway, placeholder rewrite

packages/db/sql/0020_public_school_share.sql
packages/db/src/schema.ts

apps/web/src/
├── app/admin/installations/page.tsx             # assign, rename, withdraw, serving state
├── app/api/admin/installations/share/route.ts
├── app/api/installations/heartbeat/route.ts     # return assigned public name
├── lib/installations.ts
└── lib/public-path.ts                           # prefix helper for fetch, forms, location
```

**Structure Decision**: Keep the existing monorepo. Add sharing to the current admin installations page, the current heartbeat, Caddy, and the auto-updated school image. Do not create a second teacher application. Do not require a school Compose change.

## Complexity Tracking

No constitution violation needs a complexity justification. The second in-image web listener exists so LAN addresses stay unchanged while the public path can carry `/riss`.
