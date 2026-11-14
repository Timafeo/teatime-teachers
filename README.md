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
