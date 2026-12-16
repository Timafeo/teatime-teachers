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

`docker-compose.school.yml` builds one container. Postgres and the school-key worker stay inside it and are not published. The teacher site is published on port 80 and on port 3000. On a server, allow inbound HTTP and open `http://SERVER_IP`. On the same machine, `http://localhost:3000` still works. `BILLING_ENABLED` is false, so this copy does not ask the school to pay. The first start stores generated secrets in the volume. Keep that volume: replacing it makes saved school keys unreadable.

```bash
docker compose -f docker-compose.school.yml up -d --build
```

The container speaks HTTP. A trusted certificate cannot be issued for a bare IP address. When a domain is attached later, put TLS in front of this container and set `APP_ORIGIN` to the `https://` address teachers use. Until that TLS endpoint exists, leave `APP_ORIGIN` on an `http://` value so the login cookie is sent. A published-pages address will be a second port on this same container when that feature is built. It is not published yet, so this image cannot serve teacher pages on a second origin.
