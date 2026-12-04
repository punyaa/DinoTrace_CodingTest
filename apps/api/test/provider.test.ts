import { describe, expect, test } from 'vitest'
import type { GenerationRow } from '../src/db/schema.js'
import { submitToProvider } from '../src/provider/stub.js'

function generation(prompt: string): GenerationRow {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    workspaceId: '11111111-1111-4111-8111-111111111111',
    idempotencyKey: 'provider-test',
    requestHash: 'test-hash',
    prompt,
    modelId: 'model-a',
    durationSeconds: 4,
    status: 'running',
    resultUrl: null,
    errorMessage: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    startedAt: new Date('2026-01-01T00:00:01.000Z'),
    completedAt: null,
  }
}

describe('provider stub', () => {
  test('returns the configured sample video for a normal prompt', async () => {
    const outcome = await submitToProvider(generation('A paper boat on a slow river'))

    expect(outcome).toEqual({ ok: true, resultUrl: '/samples/sample.mp4' })
  })

  test('fails predictably when the prompt begins with fail:', async () => {
    const outcome = await submitToProvider(generation('fail: provider rejected the request'))

    expect(outcome.ok).toBe(false)
    if (!outcome.ok) {
      expect(outcome.errorMessage).toContain('could not generate')
    }
  })
})
