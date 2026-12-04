import { createHash } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { canonicalRequest, createGenerationBody } from '@mira/shared'
import { requireWorkspace } from '../auth.js'
import { generationsFor, toView } from '../repo/generations.js'

const hash = (value: string) => createHash('sha256').update(value).digest('hex')

export async function generationRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireWorkspace)

  app.post('/api/generations', async (request, reply) => {
    const idempotencyKey = request.headers['idempotency-key']

    if (typeof idempotencyKey !== 'string' || idempotencyKey.trim().length === 0) {
      return reply
        .code(400)
        .send({ error: { code: 'missing_idempotency_key', message: 'An Idempotency-Key header is required.' } })
    }

    const parsed = createGenerationBody.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: 'invalid_request',
          message: 'Check the highlighted fields.',
          fields: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      })
    }

    const repo = generationsFor(request.workspace.id)
    const result = await repo.create({
      idempotencyKey: idempotencyKey.trim(),
      requestHash: hash(canonicalRequest(parsed.data)),
      body: parsed.data,
    })

    if (result.outcome === 'key_reused_with_different_body') {
      return reply.code(409).send({
        error: {
          code: 'idempotency_key_reused',
          message: 'That Idempotency-Key was already used for a different request.',
        },
      })
    }

    request.log.info(
      { generationId: result.row.id, workspaceId: request.workspace.id, reused: result.outcome === 'existing' },
      'generation requested',
    )

    // 202 either way: a duplicate is the same accepted request, not a new one.
    return reply.code(202).send(toView(result.row))
  })

  app.get<{ Params: { id: string } }>('/api/generations/:id', async (request, reply) => {
    const repo = generationsFor(request.workspace.id)
    const row = await repo.findById(request.params.id)

    // Another workspace's request and a request that does not exist are
    // indistinguishable from the outside, by design. A 403 would confirm the id.
    if (!row) {
      return reply.code(404).send({ error: { code: 'not_found', message: 'No such request.' } })
    }

    return reply.send(toView(row))
  })
}
