# Teatime Teachers

Open-source tools for teachers. A teacher brings their own API key and calls the provider from their own browser. A school can subscribe, keep one key on the server, and share it with teachers without exposing it.

This repository is the new foundation. `Teatime_To-Go_Latest` is the current Chrome extension and the behavior reference. It is not the runtime of the new app.

## Layout

- `apps/web` is the site.
- `apps/egress` is the worker that will make school API calls. It is the only process that should ever hold the school key secret.
- `packages/db` is the Postgres schema.
- `packages/client-ai` is the shared browser client for unlocking a personal key and streaming provider results.
- `docker-compose.yml` starts Postgres for local development.

## Local development

Install [Docker Desktop](https://www.docker.com/products/docker-desktop/), then:

```bash
docker compose up -d
npm install
npm run dev
```

The site runs at `http://localhost:3000`. The egress health check is `npm run dev:egress`, then `http://localhost:3001/health`.

Copy `.env.example` to `.env` when a command needs the database URL. Billing stays off for local and self-hosted runs.

## One-container school copy

`docker-compose.school.yml` builds the app container and runs Caddy in front of it. Postgres and the school-key worker stay inside the app container and are not published. Caddy listens on ports 80 and 443, gets a certificate for `temp.teatimeteachers.com`, and forwards to the app. `BILLING_ENABLED` is false, so this copy does not ask the school to pay. The first start stores generated secrets in the volume. Keep that volume: replacing it makes saved school keys unreadable.

```bash
docker compose -f docker-compose.school.yml up -d --build
```

The public address is `https://temp.teatimeteachers.com`. `APP_ORIGIN` is that same address, so the login cookie is marked Secure. `DEPLOYMENT_MODE` is `central` on this public copy. A published-pages address will be a second port on the app container when that feature is built. It is not published yet, so this image cannot serve teacher pages on a second origin.

## Local school copy

A school machine needs Docker Desktop, then `setup-local.ps1`. That script finds the LAN address, writes the local settings, and starts the app, updater, and Docker proxy. Setup notes are in `deploy/LOCAL_SETUP.md`. Pushing to `main` still rebuilds the public site, and also publishes `ghcr.io/timafeo/teatime-teachers` for local installations.
