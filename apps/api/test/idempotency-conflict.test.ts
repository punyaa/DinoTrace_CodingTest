import { afterAll, beforeEach, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { authHeaders, buildTestApp, countRows, resetDatabase, teardown, workspaceA } from './helpers.js'

let app: FastifyInstance

beforeEach(async () => {
  app = app ?? (await buildTestApp())
  await resetDatabase()
})

afterAll(async () => {
  await teardown(app)
})

const original = { prompt: 'A lantern drifting over still water', modelId: 'model-a', durationSeconds: 4 }

test('the same key with a different body returns 409', async () => {
  const key = 'conflict-key-1'

  const first = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token, key),
    payload: original,
  })
  expect(first.statusCode).toBe(202)

  const changed = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token, key),
    payload: { ...original, prompt: 'Something else entirely' },
  })

  expect(changed.statusCode).toBe(409)
  expect(changed.json().error.code).toBe('idempotency_key_reused')
  expect(await countRows('generations')).toBe(1)
})

test('whitespace and key order do not count as a different body', async () => {
  const key = 'conflict-key-2'

  const first = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token, key),
    payload: original,
  })

  // Same request, differently shaped payload: padded prompt, reordered keys.
  const equivalent = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token, key),
    payload: {
      durationSeconds: original.durationSeconds,
      modelId: original.modelId,
      prompt: `  ${original.prompt}  `,
    },
  })

  expect(equivalent.statusCode).toBe(202)
  expect(equivalent.json().id).toBe(first.json().id)
})

test('the same key in a different workspace is a different request', async () => {
  const key = 'shared-key'
  const { workspaceB } = await import('./helpers.js')

  const a = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token, key),
    payload: original,
  })
  const b = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceB.token, key),
    payload: original,
  })

  expect(a.statusCode).toBe(202)
  expect(b.statusCode).toBe(202)
  expect(a.json().id).not.toBe(b.json().id)
  expect(await countRows('generations')).toBe(2)
})
