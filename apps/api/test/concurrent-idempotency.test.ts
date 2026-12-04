import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import {
  authHeaders,
  buildTestApp,
  countRows,
  resetDatabase,
  teardown,
  waitForTerminal,
  workspaceA,
} from './helpers.js'
import { startWorker } from '../src/jobs/generate.worker.js'

let app: FastifyInstance

// The worker runs for the whole file, exactly as it does in server.ts where it
// starts before the HTTP listener accepts anything.
beforeAll(async () => {
  app = await buildTestApp()
  await startWorker()
})

beforeEach(async () => {
  await resetDatabase()
})

afterAll(async () => {
  await teardown(app)
})

const body = { prompt: 'A lantern drifting over still water', modelId: 'model-a', durationSeconds: 4 }

test('two simultaneous identical requests create one request and one provider submission', async () => {
  const key = 'concurrent-key-1'

  const [first, second] = await Promise.all([
    app.inject({ method: 'POST', url: '/api/generations', headers: authHeaders(workspaceA.token, key), payload: body }),
    app.inject({ method: 'POST', url: '/api/generations', headers: authHeaders(workspaceA.token, key), payload: body }),
  ])

  expect(first.statusCode).toBe(202)
  expect(second.statusCode).toBe(202)

  // Both callers are handed the same durable request.
  expect(first.json().id).toBe(second.json().id)
  expect(await countRows('generations')).toBe(1)

  // And the provider is called exactly once for it.
  await waitForTerminal(app, workspaceA.token, first.json().id)
  expect(await countRows('provider_submissions')).toBe(1)
})

test('ten simultaneous identical requests still produce one submission', async () => {
  const key = 'concurrent-key-burst'

  const responses = await Promise.all(
    Array.from({ length: 10 }, () =>
      app.inject({
        method: 'POST',
        url: '/api/generations',
        headers: authHeaders(workspaceA.token, key),
        payload: body,
      }),
    ),
  )

  expect(responses.every((r) => r.statusCode === 202)).toBe(true)
  const ids = new Set(responses.map((r) => r.json().id))
  expect(ids.size).toBe(1)
  expect(await countRows('generations')).toBe(1)

  await waitForTerminal(app, workspaceA.token, [...ids][0] as string)
  expect(await countRows('provider_submissions')).toBe(1)
})

test('replaying the same key after completion does not resubmit', async () => {
  const key = 'replay-key-1'

  const created = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token, key),
    payload: body,
  })
  expect(created.statusCode).toBe(202)

  await waitForTerminal(app, workspaceA.token, created.json().id)
  expect(await countRows('provider_submissions')).toBe(1)

  // This is what a page refresh plus a resubmit looks like.
  const replay = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token, key),
    payload: body,
  })

  expect(replay.statusCode).toBe(202)
  expect(replay.json().id).toBe(created.json().id)
  expect(replay.json().status).toBe('succeeded')
  expect(await countRows('generations')).toBe(1)
  expect(await countRows('provider_submissions')).toBe(1)
})

test('a failing provider leaves the request failed with a readable message', async () => {
  const created = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token, 'failure-key-1'),
    payload: { ...body, prompt: 'fail: this one should not render' },
  })
  expect(created.statusCode).toBe(202)

  const final = await waitForTerminal(app, workspaceA.token, created.json().id)
  expect(final.status).toBe('failed')
  expect(final.errorMessage).toBeTruthy()
  expect(final.resultUrl).toBeNull()
  expect(await countRows('provider_submissions')).toBe(1)
})
