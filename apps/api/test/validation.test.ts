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

const valid = { prompt: 'A lantern drifting over still water', modelId: 'model-a', durationSeconds: 4 }

const cases: { name: string; payload: Record<string, unknown>; field: string }[] = [
  { name: 'missing model', payload: { prompt: valid.prompt, durationSeconds: 4 }, field: 'modelId' },
  { name: 'unknown model', payload: { ...valid, modelId: 'model-z' }, field: 'modelId' },
  { name: 'empty prompt', payload: { ...valid, prompt: '   ' }, field: 'prompt' },
  { name: 'prompt over 500 characters', payload: { ...valid, prompt: 'x'.repeat(501) }, field: 'prompt' },
  { name: 'missing duration', payload: { prompt: valid.prompt, modelId: 'model-a' }, field: 'durationSeconds' },
  { name: 'duration not offered by model-a', payload: { ...valid, durationSeconds: 5 }, field: 'durationSeconds' },
  { name: 'duration not offered by model-b', payload: { ...valid, modelId: 'model-b', durationSeconds: 4 }, field: 'durationSeconds' },
  { name: 'non-integer duration', payload: { ...valid, durationSeconds: 4.5 }, field: 'durationSeconds' },
]

for (const testCase of cases) {
  test(`rejects ${testCase.name} with 400 and persists nothing`, async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/generations',
      headers: authHeaders(workspaceA.token, `validation-${testCase.name}`),
      payload: testCase.payload,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().error.code).toBe('invalid_request')
    expect(response.json().error.fields.map((f: { path: string }) => f.path)).toContain(testCase.field)
    expect(await countRows('generations')).toBe(0)
  })
}

test('a missing Idempotency-Key header is rejected', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token),
    payload: valid,
  })

  expect(response.statusCode).toBe(400)
  expect(response.json().error.code).toBe('missing_idempotency_key')
  expect(await countRows('generations')).toBe(0)
})

test('model-b accepts its own durations', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token, 'model-b-key'),
    payload: { ...valid, modelId: 'model-b', durationSeconds: 10 },
  })

  expect(response.statusCode).toBe(202)
  expect(response.json().status).toBe('queued')
})
