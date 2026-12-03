import { z } from 'zod'

/**
 * The two supplied models and the durations each one allows.
 * Kept here so the API and the browser cannot disagree about the rules.
 */
export const MODELS = {
  'model-a': { label: 'Model A', durations: [4, 8] },
  'model-b': { label: 'Model B', durations: [5, 10] },
} as const

export type ModelId = keyof typeof MODELS
export const MODEL_IDS = Object.keys(MODELS) as [ModelId, ...ModelId[]]

export const PROMPT_MAX = 500

export const createGenerationBody = z
  .object({
    prompt: z.string().trim().min(1, 'Enter a prompt.').max(PROMPT_MAX, `Use ${PROMPT_MAX} characters or fewer.`),
    modelId: z.enum(MODEL_IDS, { message: 'Choose a model.' }),
    durationSeconds: z.number().int({ message: 'Choose a duration.' }),
  })
  .superRefine((value, ctx) => {
    const allowed = MODELS[value.modelId].durations as readonly number[]
    if (!allowed.includes(value.durationSeconds)) {
      ctx.addIssue({
        code: 'custom',
        path: ['durationSeconds'],
        message: `${value.modelId} supports ${allowed.join(' or ')} seconds.`,
      })
    }
  })

export type CreateGenerationBody = z.infer<typeof createGenerationBody>

export const GENERATION_STATUSES = ['queued', 'running', 'succeeded', 'failed'] as const
export type GenerationStatus = (typeof GENERATION_STATUSES)[number]
export const TERMINAL_STATUSES: GenerationStatus[] = ['succeeded', 'failed']

export type GenerationView = {
  id: string
  status: GenerationStatus
  prompt: string
  modelId: ModelId
  durationSeconds: number
  resultUrl: string | null
  errorMessage: string | null
  createdAt: string
  completedAt: string | null
}

/**
 * The exact bytes we hash to decide whether a reused Idempotency-Key
 * carries the same request. Hashing the PARSED body (not the raw payload)
 * means whitespace and key order cannot cause a false 409.
 */
export function canonicalRequest(body: CreateGenerationBody): string {
  return JSON.stringify({
    durationSeconds: body.durationSeconds,
    modelId: body.modelId,
    prompt: body.prompt,
  })
}
