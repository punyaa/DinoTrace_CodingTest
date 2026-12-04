import { sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/app.js'
import { WORKSPACES } from '../src/auth.js'
import { db, pool } from '../src/db/client.js'
import { stopBoss } from '../src/jobs/boss.js'
import { startWorker } from '../src/jobs/generate.worker.js'

export const workspaceA = WORKSPACES[0]
export const workspaceB = WORKSPACES[1]

export async function resetDatabase() {
  await db.execute(sql`TRUNCATE provider_submissions, generations RESTART IDENTITY CASCADE`)
  // Also clear the queue. A job left behind by an earlier run points at a
  // generation that no longer exists, and a worker chewing through that backlog
  // is slow enough to make the timing assertions below flaky.
  await db.execute(sql`DELETE FROM pgboss.job`).catch(() => undefined)
  for (const workspace of WORKSPACES) {
    await db.execute(
      sql`INSERT INTO workspaces (id, name) VALUES (${workspace.id}, ${workspace.name}) ON CONFLICT (id) DO NOTHING`,
    )
  }
}

export async function buildTestApp(): Promise<FastifyInstance> {
  const app = await buildApp()
  await app.ready()
  return app
}

export async function withWorker<T>(fn: () => Promise<T>): Promise<T> {
  await startWorker()
  try {
    return await fn()
  } finally {
    await stopBoss()
  }
}

export async function teardown(app?: FastifyInstance) {
  if (app) await app.close()
  await stopBoss()
  await pool.end()
}

export function authHeaders(token: string, idempotencyKey?: string) {
  const headers: Record<string, string> = {
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
  }
  if (idempotencyKey) headers['idempotency-key'] = idempotencyKey
  return headers
}

export async function waitForTerminal(
  app: FastifyInstance,
  token: string,
  id: string,
  timeoutMs = 15_000,
): Promise<{ status: string; resultUrl: string | null; errorMessage: string | null }> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const response = await app.inject({
      method: 'GET',
      url: `/api/generations/${id}`,
      headers: authHeaders(token),
    })
    const body = response.json() as { status: string; resultUrl: string | null; errorMessage: string | null }
    if (body.status === 'succeeded' || body.status === 'failed') return body
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`generation ${id} did not reach a terminal state in ${timeoutMs}ms`)
}

export async function countRows(table: 'generations' | 'provider_submissions'): Promise<number> {
  const result =
    table === 'generations'
      ? await db.execute(sql`SELECT count(*)::int AS count FROM generations`)
      : await db.execute(sql`SELECT count(*)::int AS count FROM provider_submissions`)
  const rows = result.rows as { count: number }[]
  return rows[0]?.count ?? 0
}
