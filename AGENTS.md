# AGENTS.md

A [Hono](https://hono.dev) app running on Node.js for learning backend fundamentals (HTTP, DB, logs, memory, process control). The Hono app is `src/http/app.ts` (default export); `src/server.ts` serves it with `@hono/node-server` on port 3000 and handles graceful shutdown.

## Layout

- `src/server.ts` — entrypoint: `@hono/node-server` + SIGTERM/SIGINT shutdown
- `src/http/app.ts` — Hono app; middleware order is documented at the top
- `src/http/middleware/` — request context (ALS), request logger
- `src/http/routes/` — HTTP boundary only (`users`, `lab`)
- `src/usecase/` — Hono-independent business logic (plain functions)
- `src/infra/` — `pg` Pool + Drizzle (`schema.ts` is the source of truth; `db.ts` wraps the pool with `drizzle()`)
- `src/shared/` — `context.ts` (AsyncLocalStorage), `logger.ts` (Pino)
- `drizzle.config.ts` — drizzle-kit config (`db:push` applies the schema, `db:generate` emits SQL migrations)
- `scripts/seed.sh` — seed script (shell practice: `set -euo pipefail`, arg parsing, until-loop, heredoc, `$(...)`)

## Run

The commands below are written for npm. If the project has a `pnpm-lock.yaml`, `yarn.lock`, or `bun.lock`, use that package manager instead.

- `pnpm install`
- `pnpm db:up` starts Postgres 17 in Docker; `pnpm db:push` applies the Drizzle schema; `pnpm db:seed` inserts users.
- `pnpm dev` starts the server with tsx in watch mode. It is for humans; do not start it to check your work.
- `pnpm build` compiles with tsc to `dist/`; `pnpm start` runs it.

## Hono CLI

Run `npx hono --help` first, and use the CLI instead of a dev server.
The app is not at the default path, so pass `src/http/app.ts` to every command: `npx hono routes src/http/app.ts`.

## Docs

Fetch https://hono.dev/llms.txt to find the page, then fetch it with the `Accept: text/markdown` header, for example `curl -H "Accept: text/markdown" https://hono.dev/docs/guides/best-practices`.
