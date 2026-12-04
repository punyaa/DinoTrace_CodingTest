import type { CreateGenerationBody, GenerationView } from '@mira/shared'

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

export type ApiError = {
  code: string
  message: string
  fields?: { path: string; message: string }[]
}

export type CreateGenerationResult =
  | { ok: true; generation: GenerationView }
  | { ok: false; status: number; error: ApiError }

export async function createGeneration(
  token: string,
  idempotencyKey: string,
  body: CreateGenerationBody,
): Promise<CreateGenerationResult> {
  const response = await fetch(`${apiUrl}/api/generations`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'idempotency-key': idempotencyKey,
    },
    body: JSON.stringify(body),
  })
  const payload = await response.json()

  if (!response.ok) {
    return { ok: false, status: response.status, error: payload.error as ApiError }
  }
  return { ok: true, generation: payload as GenerationView }
}

export async function fetchGeneration(token: string, id: string): Promise<GenerationView | null> {
  const response = await fetch(`${apiUrl}/api/generations/${id}`, {
    headers: { authorization: `Bearer ${token}` },
    cache: 'no-store',
  })

  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Could not load the request (${response.status}).`)
  return (await response.json()) as GenerationView
}
