import { and, eq } from 'drizzle-orm'
import type { Job } from 'pg-boss'
import { db } from '../db/client.js'
import { generations, providerSubmissions } from '../db/schema.js'
import { submitToProvider } from '../provider/stub.js'
import { GENERATE_QUEUE, getBoss } from './boss.js'

type GenerateJobData = { generationId: string }

/**
 * Runs one generation.
 *
 * The first statement is a conditional claim. Only a row still sitting in
 * `queued` can be moved to `running`, and the update returns the row only to
 * the caller that won. Any other delivery of the same job returns here without
 * calling the provider, so a retried or duplicated job cannot submit twice.
 */
export async function runGeneration(generationId: string): Promise<void> {
  const claimed = await db
    .update(generations)
    .set({ status: 'running', startedAt: new Date() })
    .where(and(eq(generations.id, generationId), eq(generations.status, 'queued')))
    .returning()

  const row = claimed[0]
  if (!row) {
    console.info({ generationId, reason: 'not_queued' }, 'skipped: already claimed or finished')
    return
  }

  // Recorded before the call, so a provider call that never returns still
  // leaves evidence that it was made.
  await db.insert(providerSubmissions).values({ generationId: row.id })

  const outcome = await submitToProvider(row)

  await db
    .update(generations)
    .set(
      outcome.ok
        ? { status: 'succeeded', resultUrl: outcome.resultUrl, completedAt: new Date() }
        : { status: 'failed', errorMessage: outcome.errorMessage, completedAt: new Date() },
    )
    .where(and(eq(generations.id, row.id), eq(generations.status, 'running')))

  console.info({ generationId: row.id, status: outcome.ok ? 'succeeded' : 'failed' }, 'generation finished')
}

export async function startWorker() {
  const boss = await getBoss()
  // LISTEN/NOTIFY wakes the worker immediately. These intervals are worker
  // options in pg-boss 12: two seconds if NOTIFY is unavailable, and a five
  // second correctness backstop while it is active.
  await boss.work<GenerateJobData>(
    GENERATE_QUEUE,
    { pollingIntervalSeconds: 2, notifyPollingIntervalSeconds: 5 },
    async (jobs: Job<GenerateJobData>[]) => {
      for (const job of jobs) {
        await runGeneration(job.data.generationId)
      }
    }
  )
  console.info({ queue: GENERATE_QUEUE }, 'worker started')
}
