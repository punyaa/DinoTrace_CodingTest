-- Workspaces are fixtures for this exercise: two rows, seeded, never created at runtime.
CREATE TABLE IF NOT EXISTS workspaces (
  id    uuid PRIMARY KEY,
  name  text NOT NULL
);

DO $$ BEGIN
  CREATE TYPE generation_status AS ENUM ('queued', 'running', 'succeeded', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS generations (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id      uuid NOT NULL REFERENCES workspaces(id),
  idempotency_key   text NOT NULL,
  request_hash      text NOT NULL,
  prompt            text NOT NULL,
  model_id          text NOT NULL,
  duration_seconds  integer NOT NULL,
  status            generation_status NOT NULL DEFAULT 'queued',
  result_url        text,
  error_message     text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  started_at        timestamptz,
  completed_at      timestamptz
);

-- This single constraint is what makes concurrent duplicate submissions safe.
-- Application-level "check then insert" loses the race; the database does not.
CREATE UNIQUE INDEX IF NOT EXISTS generations_ws_key_uniq
  ON generations (workspace_id, idempotency_key);

-- One row per call we actually made to the provider. This is the evidence that
-- a duplicate request did not cause a second (paid) submission.
CREATE TABLE IF NOT EXISTS provider_submissions (
  id             bigserial PRIMARY KEY,
  generation_id  uuid NOT NULL REFERENCES generations(id),
  submitted_at   timestamptz NOT NULL DEFAULT now()
);
