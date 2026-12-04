import { describe, expect, test } from 'vitest'
import { canonicalRequest, createGenerationBody } from '@mira/shared'

describe('generation request rules', () => {
  test('accepts a supported model and duration', () => {
    const result = createGenerationBody.safeParse({
      prompt: 'A paper boat on a slow river',
      modelId: 'model-a',
      durationSeconds: 4,
    })

    expect(result.success).toBe(true)
  })

  test('rejects a duration that the selected model does not support', () => {
    const result = createGenerationBody.safeParse({
      prompt: 'A paper boat on a slow river',
      modelId: 'model-a',
      durationSeconds: 5,
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['durationSeconds'])
    }
  })

  test('trims prompt whitespace before the request is used', () => {
    const result = createGenerationBody.parse({
      prompt: '  A paper boat on a slow river  ',
      modelId: 'model-b',
      durationSeconds: 10,
    })

    expect(result.prompt).toBe('A paper boat on a slow river')
  })

  test('canonical request output does not depend on object key order', () => {
    const first = canonicalRequest({
      prompt: 'A paper boat on a slow river',
      modelId: 'model-a',
      durationSeconds: 4,
    })
    const second = canonicalRequest({
      durationSeconds: 4,
      modelId: 'model-a',
      prompt: 'A paper boat on a slow river',
    })

    expect(first).toBe(second)
  })
})
