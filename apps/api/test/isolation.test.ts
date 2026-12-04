import { afterAll, beforeEach, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import {
  authHeaders,
  buildTestApp,
  resetDatabase,
  teardown,
  workspaceA,
  workspaceB,
} from './helpers.js'

let app: FastifyInstance

beforeEach(async () => {
  app = app ?? (await buildTestApp())
  await resetDatabase()
})

afterAll(async () => {
  await teardown(app)
})

const body = { prompt: 'A lantern drifting over still water', modelId: 'model-a', durationSeconds: 4 }

/**
 * The database is deliberately POPULATED for this test. An empty database
 * proves nothing about isolation, as their own assessment guide points out.
 */
test('a populated foreign workspace request is not reachable, and leaks nothing', async () => {
  const createdInB = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceB.token, 'workspace-b-key'),
    payload: body,
  })
  expect(createdInB.statusCode).toBe(202)
  const foreignId = createdInB.json().id as string

  // Workspace B can read its own request.
  const asOwner = await app.inject({
    method: 'GET',
    url: `/api/generations/${foreignId}`,
    headers: authHeaders(workspaceB.token),
  })
  expect(asOwner.statusCode).toBe(200)

  // Workspace A cannot, and is told nothing that confirms the id exists.
  const asStranger = await app.inject({
    method: 'GET',
    url: `/api/generations/${foreignId}`,
    headers: authHeaders(workspaceA.token),
  })
  expect(asStranger.statusCode).toBe(404)
  expect(asStranger.json().error.code).toBe('not_found')
  expect(asStranger.body).not.toContain(body.prompt)
  expect(asStranger.body).not.toContain(workspaceB.id)
})

test('an unknown id and a foreign id are indistinguishable', async () => {
  const createdInB = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceB.token, 'workspace-b-key-2'),
    payload: body,
  })
  const foreignId = createdInB.json().id as string
  const unknownId = '33333333-3333-4333-8333-333333333333'

  const foreign = await app.inject({
    method: 'GET',
    url: `/api/generations/${foreignId}`,
    headers: authHeaders(workspaceA.token),
  })
  const unknown = await app.inject({
    method: 'GET',
    url: `/api/generations/${unknownId}`,
    headers: authHeaders(workspaceA.token),
  })

  expect(foreign.statusCode).toBe(unknown.statusCode)
  expect(foreign.body).toBe(unknown.body)
})

test('requests without a valid token are rejected', async () => {
  const anonymous = await app.inject({ method: 'GET', url: '/api/generations/whatever' })
  expect(anonymous.statusCode).toBe(401)

  const badToken = await app.inject({
    method: 'GET',
    url: '/api/generations/whatever',
    headers: authHeaders('not-a-real-token'),
  })
  expect(badToken.statusCode).toBe(401)
})

test('the workspace cannot be chosen from the request body', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/api/generations',
    headers: authHeaders(workspaceA.token, 'body-injection-key'),
    payload: { ...body, workspaceId: workspaceB.id },
  })

  expect(response.statusCode).toBe(202)

  // The request belongs to A, whatever the payload claimed.
  const asB = await app.inject({
    method: 'GET',
    url: `/api/generations/${response.json().id}`,
    headers: authHeaders(workspaceB.token),
  })
  expect(asB.statusCode).toBe(404)
})
