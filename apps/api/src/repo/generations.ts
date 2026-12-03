import { and, eq, sql } from 'drizzle-orm'
import { fromDrizzle } from 'pg-boss'
import type { CreateGenerationBody, GenerationView, ModelId } from '@mira/shared'
import { db } from '../db/client.js'
import { generations, providerSubmissions, type GenerationRow } from '../db/schema.js'
import { GENERATE_QUEUE, getBoss } from '../jobs/boss.js'

export type CreateResult =
  | { outcome: 'created'; row: GenerationRow }
  | { outcome: 'existing'; row: GenerationRow }
  | { outcome: 'key_reused_with_different_body' }

/**
 * Every query in here is bound to one workspace. Handlers never touch `db`
 * directly, so there is no code path that can forget the filter.
 */
export function generationsFor(workspaceId: string) {
  async function findById(id: string): Promise<GenerationRow | null> {
    const rows = await db
      .select()
      .from(generations)
      .where(and(eq(generations.id, id), eq(generations.workspaceId, workspaceId)))
      .limit(1)
    return rows[0] ?? null
  }

  async function findByIdempotencyKey(key: string): Promise<GenerationRow | null> {
    const rows = await db
      .select()
      .from(generations)
      .where(and(eq(generations.idempotencyKey, key), eq(generations.workspaceId, workspaceId)))
      .limit(1)
    return rows[0] ?? null
  }

  async function create(input: {
    idempotencyKey: string
    requestHash: string
    body: CreateGenerationBody
  }): Promise<CreateResult> {
    const boss = await getBoss()

    // One transaction. Either the request row and its job both exist, or neither does.
    const inserted = await db.transaction(async (tx) => {
      const rows = await tx
        .insert(generations)
        .values({
          workspaceId,
          idempotencyKey: input.idempotencyKey,
          requestHash: input.requestHash,
          prompt: input.body.prompt,
          modelId: input.body.modelId,
          durationSeconds: input.body.durationSeconds,
        })
        .onConflictDoNothing()
        .returning()

      // ON CONFLICT DO NOTHING returns NOTHING on conflict: not the existing row.
      // So a duplicate is resolved below, deliberately in a separate statement.
      const row = rows[0]
      if (!row) return null

      await boss.send(GENERATE_QUEUE, { generationId: row.id }, { db: fromDrizzle(tx, sql) })
      return row
    })

    if (inserted) return { outcome: 'created', row: inserted }

    // A SEPARATE statement, on purpose. Under READ COMMITTED a new statement
    // takes a fresh snapshot, so it can see the row the other transaction just
    // committed. Folding this into the INSERT as a CTE would reuse the original
    // snapshot and could find nothing at all.
    const existing = await findByIdempotencyKey(input.idempotencyKey)
    if (!existing) {
      // The row was removed between the conflict and this read. Vanishingly
      // unlikely here (nothing deletes), so surface it rather than hide it.
      throw new Error('Conflicting request disappeared before it could be read')
    }

    if (existing.requestHash !== input.requestHash) {
      return { outcome: 'key_reused_with_different_body' }
    }

    return { outcome: 'existing', row: existing }
  }

  async function countProviderSubmissions(generationId: string): Promise<number> {
    const rows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(providerSubmissions)
      .where(eq(providerSubmissions.generationId, generationId))
    return rows[0]?.count ?? 0
  }

  return { findById, findByIdempotencyKey, create, countProviderSubmissions }
}

export function toView(row: GenerationRow): GenerationView {
  return {
    id: row.id,
    status: row.status,
    prompt: row.prompt,
    modelId: row.modelId as ModelId,
    durationSeconds: row.durationSeconds,
    resultUrl: row.resultUrl,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  }
}
