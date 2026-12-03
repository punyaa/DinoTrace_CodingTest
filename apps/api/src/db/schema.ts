import { bigserial, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

export const generationStatus = pgEnum('generation_status', ['queued', 'running', 'succeeded', 'failed'])

export const workspaces = pgTable('workspaces', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
})

export const generations = pgTable(
  'generations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    idempotencyKey: text('idempotency_key').notNull(),
    requestHash: text('request_hash').notNull(),
    prompt: text('prompt').notNull(),
    modelId: text('model_id').notNull(),
    durationSeconds: integer('duration_seconds').notNull(),
    status: generationStatus('status').notNull().default('queued'),
    resultUrl: text('result_url'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [uniqueIndex('generations_ws_key_uniq').on(table.workspaceId, table.idempotencyKey)],
)

export const providerSubmissions = pgTable('provider_submissions', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  generationId: uuid('generation_id')
    .notNull()
    .references(() => generations.id),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
})

export type GenerationRow = typeof generations.$inferSelect
