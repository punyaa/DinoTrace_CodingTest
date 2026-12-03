import { env } from '../env.js'
import type { GenerationRow } from '../db/schema.js'

export type ProviderOutcome =
  | { ok: true; resultUrl: string }
  | { ok: false; errorMessage: string }

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Deterministic stand-in for the real generation service.
 *
 * Controls, documented in the README so a reviewer can drive it without
 * reading this file:
 *   - a prompt beginning "fail:" always fails
 *   - PROVIDER_DELAY_MS sets how long a generation takes
 *
 * This function never writes to the database. The caller records the
 * submission, so "how many times did we call the provider" stays answerable
 * with a single SQL count.
 */
export async function submitToProvider(row: GenerationRow): Promise<ProviderOutcome> {
  await sleep(env.PROVIDER_DELAY_MS)

  if (row.prompt.toLowerCase().startsWith('fail:')) {
    return { ok: false, errorMessage: 'The provider could not generate this video. Edit the prompt and try again.' }
  }

  return { ok: true, resultUrl: env.SAMPLE_VIDEO_URL }
}
