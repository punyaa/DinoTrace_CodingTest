import { Writable } from 'node:stream'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { buildApp } from '../src/app.js'
import { authHeaders, resetDatabase, teardown, workspaceA } from './helpers.js'

let app: FastifyInstance
let captured: string[] = []

const sink = new Writable({
  write(chunk, _encoding, done) {
    captured.push(String(chunk))
    done()
  },
})

beforeAll(async () => {
  app = await buildApp({ logStream: sink, logLevel: 'info' })
  await app.ready()
})

beforeEach(async () => {
  await resetDatabase()
  captured = []
})

afterAll(async () => {
  await teardown(app)
})

const secretPrompt = 'Bluebird-7391 confidential storyboard for the Kyoto pitch'

test('successful requests do not log private request values', async () => {
  const created = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token, 'logging-key-1'),
    payload: { prompt: secretPrompt, modelId: 'model-a', durationSeconds: 4 },
  })
  expect(created.statusCode).toBe(202)

  await app.inject({
    method: 'GET',
    url: `/api/generations/${created.json().id}`,
    headers: authHeaders(workspaceA.token),
  })

  const logs = captured.join('\n')
  expect(logs).toContain('request completed')
  expect(logs).toContain(created.json().id)
  expect(logs).not.toContain(secretPrompt)
  expect(logs).not.toContain(workspaceA.token)
  expect(logs).not.toContain('logging-key-1')
  expect(logs).not.toContain('sample.mp4')
})

test('rejected requests do not log the prompt', async () => {
  const rejected = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token, 'logging-key-2'),
    payload: { prompt: secretPrompt, modelId: 'model-a', durationSeconds: 5 },
  })
  expect(rejected.statusCode).toBe(400)

  const logs = captured.join('\n')
  expect(logs).toContain('request completed')
  expect(logs).not.toContain(secretPrompt)
})
