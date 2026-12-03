# Video request workspace

A small workspace for requesting generated videos against a simulated provider.
Built for the DinoTrace practical exercise.

The interesting part of this service is not the form. It is that one click starts
a job that takes minutes, costs money, and may fail for reasons the caller does
not control. Everything below is organised around making that honest and safe.

## Status

| Area | State |
| --- | --- |
| API, persistence, background worker, provider stub | Complete |
| Idempotency, workspace isolation, validation | Complete, with tests |
| Browser UI | In progress |
| Playwright journey test | In progress |

## Setup

Requires Node 20+ and pnpm. Postgres can come from Docker or a local install.

```bash
cp .env.example .env
docker compose up -d        # or point DATABASE_URL at your own Postgres
pnpm install
pnpm migrate
pnpm seed
pnpm dev                    # API on http://localhost:3001
```

Without Docker, create a database and user to match `.env`:

```bash
createdb dinotrace
psql -d dinotrace -c "CREATE ROLE dino LOGIN PASSWORD 'dino' SUPERUSER"
```

## Tests

```bash
pnpm test
```

21 tests covering concurrency, idempotency conflicts, workspace isolation and
validation. They run against the same database as development and clean up
after themselves.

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

**Progress is honest.** The provider reports no progress, so the UI shows elapsed
time and an indeterminate indicator rather than an invented percentage.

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
set to 5 seconds here. See `src/jobs/boss.ts`.

**One process.** The API and the worker run in the same process. Production would
separate them so that generation load cannot affect request latency.

**No RLS.** Isolation is enforced by scoped repositories and covered by tests.
Postgres row level security would add defence in depth and is the first thing I
would add on the data side.

## With another day

1. The Playwright journey test running in CI, which is the one piece of
   verification currently missing.
2. A reaper for requests stuck in `running`, which turns the restart limitation
   above from a known gap into handled behaviour.
3. Row level security as a second layer behind the scoped repositories.
4. Cancel for a queued request, which the data model already supports.

## Use of AI tools

<!-- Punyaa: confirm or correct this before submitting. It must be accurate. -->

AI assistance was used while building this, which the brief permits. It was used
for scaffolding, for drafting tests, and as a reference on the pg-boss
transactional adapter. Every design decision here is my own, I have read and run
all of the code, and I can explain and modify any part of it.

The two choices I would most want to talk through are the separate-statement
duplicate read and the transactional enqueue, both described under Design notes.

## Time taken

<!-- Punyaa: replace with the real figure. -->

Approximately N hours, of which roughly M went on project setup, since the
starter project described in the brief was not supplied.
