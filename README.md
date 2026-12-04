# Video request workspace

A small workspace for requesting generated videos against a simulated provider.
Built for the DinoTrace practical exercise.

The interesting part of this service is not the form. It is that one click starts
a job that takes minutes, costs money, and may fail for reasons the caller does
not control. Everything below is organised around making that honest and safe.

## Status

| Area | State |
| --- | --- |
| API routes, persistence, worker and provider stub | Complete |
| API startup | Complete |
| Root environment-file loading | Complete |
| Shared validation and provider behavior | Complete, 6 unit tests passing |
| Request validation integration tests | Complete, 10 tests passing |
| Workspace isolation integration tests | Complete, 4 tests passing |
| Idempotency conflict integration tests | Complete, 3 tests passing |
| Concurrent submission integration tests | Complete, 4 tests passing |
| Sensitive logging integration tests | Complete, 2 tests passing |
| Next.js application shell | Complete |
| Web API client and fixture workspace selector | Complete |
| Validated request and review form | Complete |
| Polled generation status and result UI | Complete |
| Playwright browser journey | Complete, 7 tests passing |

## Project structure

The repository is a pnpm workspace with a Next.js web app, a Fastify API and a
small shared domain package.

| Path | Responsibility |
| --- | --- |
| `packages/shared/src/index.ts` | Models, durations, request validation and shared response types |
| `apps/api/migrations` | PostgreSQL tables, indexes and constraints |
| `apps/api/src/env.ts` | Root `.env` loading, defaults and runtime validation |
| `apps/api/src/db` | Database connection and typed Drizzle table definitions |
| `apps/api/src/repo` | Workspace-scoped generation reads and writes |
| `apps/api/src/jobs` | pg-boss setup and background generation processing |
| `apps/api/src/provider` | Deterministic simulation of the external video provider |
| `apps/api/src/routes` | HTTP request validation and response handling |
| `apps/api/src/app.ts` | Fastify application assembly and health endpoint |
| `apps/api/src/server.ts` | API listener, worker startup and graceful shutdown |
| `apps/api/test` | Unit tests plus database-backed API validation tests |
| `apps/web/app` | Next.js layout, home page and global visual styles |
| `apps/web/components` | Interactive browser components such as the workspace selector |
| `apps/web/lib` | Typed API requests and fixture workspace selection |
| `apps/web/e2e` | Browser tests for validation, outcomes and workspace isolation |

The main functions have deliberately narrow roles:

- `createGenerationBody` validates and normalises an incoming request.
- `env` loads and validates runtime configuration before services start.
- `requireWorkspace` resolves the trusted workspace from its bearer token.
- `generationsFor` creates a repository whose queries are bound to one workspace.
- `getBoss` starts and reuses the PostgreSQL-backed job queue.
- `runGeneration` claims one queued request and records its provider outcome.
- `generationRoutes` defines the create and status endpoints.
- `buildApp` assembles the Fastify application and accepts a test log stream without opening a network port.
- `startWorker` registers the background queue consumer.
- `resetDatabase` gives each integration test a clean database state.
- `buildTestApp` creates the API in memory so tests do not need a network port.
- `RootLayout` provides the shared page frame and document metadata.
- `HomePage` introduces the three-stage request workflow.
- `createGeneration` submits one typed request with its idempotency key.
- `fetchGeneration` loads a workspace-scoped request without browser caching.
- `WorkspacePicker` remembers which fixture identity the browser should use.
- `RequestForm` validates a draft, presents a review step and submits it once.
- `idempotencyKeyFor` reuses a key only while retrying the same request body.
- `StatusView` polls one request at a time until it succeeds or fails.
- `RequestPage` gives each accepted request a stable status URL.

## Setup

### Prerequisites

- Node.js 20 or newer
- pnpm 9 or 10
- Docker Desktop, or a local PostgreSQL 16 installation

Check the JavaScript tools before installing dependencies:

```bash
node --version
corepack enable pnpm
pnpm --version
```

The API automatically loads the repository-root `.env` file. The browser calls
`http://localhost:3001` by default; `NEXT_PUBLIC_API_URL` can override that
address.

### One-command Docker startup

With Docker Desktop running, a reviewer can prepare and start the complete
application from the repository root with:

```bash
pnpm start:local
```

This creates `.env` from `.env.example` when it is missing, starts PostgreSQL,
waits for it to become healthy, installs dependencies, runs the migration and
seed, and starts both development servers. Open `http://localhost:3000` when the
terminal reports that the web server is ready. Stop the API and web processes
with `Ctrl+C`; PostgreSQL remains available for the next run.

For later runs, when dependencies and the database are already prepared, use:

```bash
pnpm dev
```

### Docker setup

The equivalent manual setup is:

```bash
cp .env.example .env
docker compose up -d --wait
docker compose ps           # the database should report healthy
pnpm install
pnpm migrate
pnpm seed
```

Docker exposes PostgreSQL on host port `5433`, leaving PostgreSQL's usual `5432`
available to an existing local installation. To choose another Docker port,
change both `POSTGRES_PORT` and the port in `DATABASE_URL` inside `.env`.

### Local PostgreSQL setup

For a fresh local PostgreSQL installation, create the development role and
database, then install and initialise the application:

```bash
psql -d postgres -c "CREATE ROLE dino LOGIN PASSWORD 'dino' SUPERUSER"
createdb -O dino dinotrace
cp .env.example .env
# Change DATABASE_URL in .env to use port 5432 for local PostgreSQL.
pnpm install
pnpm migrate
pnpm seed
```

The role credentials and database name match `.env.example`; only the port
changes for local PostgreSQL. If the role or database already exists, reuse it
instead of creating it again.

### Run the application

After manual setup, start both applications with:

```bash
pnpm dev                    # API on 3001 and web app on 3000
```

They can also be run separately in two terminals:

```bash
pnpm dev:api                # http://localhost:3001
pnpm dev:web                # http://localhost:3000
```

Confirm that the API is healthy, then open the application:

```bash
curl http://localhost:3001/health
# expected: {"ok":true}
```

Visit `http://localhost:3000`. Choose either fixture workspace, submit a request,
review it and wait for the simulated provider result. A prompt beginning with
`fail:` exercises the failure path.

## Tests

The short verification commands can be run independently:

```bash
pnpm typecheck              # API and web TypeScript
pnpm build                  # production web build
pnpm test                   # 29 API tests
```

Six database-independent tests cover shared request rules, prompt normalisation,
canonical request output, and deterministic provider outcomes. Twenty-three
integration tests exercise the HTTP boundary against PostgreSQL: ten verify that
invalid requests persist nothing, four verify workspace isolation with populated
data, three verify idempotency-key reuse behavior, and four exercise simultaneous
submissions and provider failures. Two verify that private request values do not
appear in successful or rejected request logs.

Seven Playwright tests cover incomplete input, the successful video journey, the
deterministic failure path, switching away from a request's workspace, the form
and request states at a 390px viewport, accessible names for every interactive
control, and a complete keyboard-only request journey with deliberate review
focus management.

```bash
pnpm --filter web exec playwright install chromium   # first run only
pnpm test:e2e              # 7 browser tests; starts API and web automatically
```

After the database is running, execute every verification step with:

```bash
pnpm verify
```

## The two fixture workspaces

Authentication is a supplied fixture, not something a caller can choose. The
workspace is resolved from the bearer token on the server; nothing in the
request body can influence it.

| Workspace | Token |
| --- | --- |
| Workspace A | `test-token-workspace-a` |
| Workspace B | `test-token-workspace-b` |

## API

### `POST /api/generations`

Headers: `Authorization: Bearer <token>`, `Idempotency-Key: <key>`

```json
{ "prompt": "A paper boat on a slow river", "modelId": "model-b", "durationSeconds": 5 }
```

Returns `202` with the persisted request. `model-a` allows 4 or 8 seconds,
`model-b` allows 5 or 10.

| Case | Response |
| --- | --- |
| New request | `202`, status `queued` |
| Same workspace, same key, same body | `202`, the same request, no second submission |
| Same key, different body | `409` |
| Invalid input, or missing `Idempotency-Key` | `400` |

### `GET /api/generations/:id`

Returns the current state, and `resultUrl` once it has succeeded. A request
belonging to another workspace returns `404`, not `403`, because `403` would
confirm the id exists.

## Driving the simulated provider

No real generation service is called.

- A prompt beginning `fail:` always fails, so the recovery path is easy to demo.
- `PROVIDER_DELAY_MS` sets how long a generation takes. It is `0` during tests.

Every call to the provider inserts a row in `provider_submissions`, so "how many
times did we submit this?" is a plain SQL count rather than something you have to
take on trust:

```sql
SELECT count(*) FROM provider_submissions WHERE generation_id = '...';
```

## Design notes

**Idempotency lives in the database, not in application code.** A unique index on
`(workspace_id, idempotency_key)` is what makes concurrent duplicates safe. A
check-then-insert in TypeScript loses that race.

**`ON CONFLICT DO NOTHING` returns nothing on conflict**, so a duplicate needs a
second read. That read is deliberately a *separate statement* rather than a CTE
in the same statement. Under READ COMMITTED a new statement takes a fresh
snapshot and can see the row another transaction just committed; a sibling
`SELECT` inside the insert statement would reuse the original snapshot and could
find nothing at all.

**The job is enqueued inside the transaction that creates the row.** pg-boss
stores its jobs in the same Postgres database, so `send()` accepts the Drizzle
transaction through `fromDrizzle(tx, sql)`. The request row and its job commit
together or not at all, which removes the window where one exists without the
other.

**The worker claims its row conditionally**, with
`UPDATE ... WHERE id = $1 AND status = 'queued' RETURNING *`. If no row comes
back, another delivery already has it, so the provider is not called again. The
same pattern keeps status transitions monotonic, so a late duplicate cannot drag
a finished request backwards.

**"Same body" means the same parsed body.** The hash is taken over the validated
and normalised object with keys in a fixed order, not the raw payload, so
whitespace or key order cannot cause a spurious `409`.

**Workspace scoping is structural.** Route handlers never touch the database
directly. They go through `generationsFor(workspaceId)`, whose every method
injects the filter, so there is no code path that can forget it.

**Progress is honest.** The provider reports no percentage, so the UI displays
only the persisted status and updates it automatically rather than inventing a
progress value.

**Polling over SSE.** The browser polls `GET /api/generations/:id`. It is the
simplest thing that meets the requirement and adds no new failure modes. Server
sent events would cut latency and chatter if this grew.

**Logging.** Request ids, generation ids, workspace ids, status and timings are
logged. Prompts, media and credentials are not. The rule that keeps this true:
never log a row object, only named fields.

## Known limitations

**Process restart.** If the worker dies between claiming a row and recording the
outcome, that request stays in `running` and nothing retries it. pg-boss would
redeliver the job, but the conditional claim then refuses it, which is the
correct trade for this exercise: better a stuck request than a second paid
submission. Production would need a reaper that moves rows stuck in `running`
past a deadline back to `queued`, together with a provider-side request id so it
can first ask whether that work already ran.

**Uncertain provider outcome.** If the provider accepts a submission and then the
connection fails, this service cannot tell whether the work happened. It records
the submission before the call, so the evidence that a call was made survives,
but it cannot reconcile the result. Production would store the provider's own job
id and reconcile against it on restart.

**Backstop polling.** pg-boss's notify backstop defaults to 30 seconds, which
would mean a 30 second stall for any job queued while the process was down. It is
set to 5 seconds here. See `apps/api/src/jobs/boss.ts`.

**One process.** The API and the worker run in the same process. Production would
separate them so that generation load cannot affect request latency.

**No RLS.** Isolation is enforced by scoped repositories and covered with
populated cross-workspace integration tests. Postgres row level security would
add defence in depth and is the first thing I would add on the data side.

## With another day

1. Run the existing API and Playwright suites in CI on every pull request.
2. A reaper for requests stuck in `running`, which turns the restart limitation
   above from a known gap into handled behaviour.
3. Row level security as a second layer behind the scoped repositories.
4. Cancel for a queued request, with a `cancelled` status and a conditional
   transition that cannot race with the worker.
