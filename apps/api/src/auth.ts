import type { FastifyReply, FastifyRequest } from 'fastify'

/**
 * Two fixed workspace identities, exactly as the brief describes: supplied test
 * fixtures, NOT a field the caller can set. The workspace is derived from the
 * bearer token on the server and nothing in the request body can influence it.
 */
export const WORKSPACES = [
  { id: '11111111-1111-4111-8111-111111111111', name: 'Workspace A', token: 'test-token-workspace-a' },
  { id: '22222222-2222-4222-8222-222222222222', name: 'Workspace B', token: 'test-token-workspace-b' },
] as const

export type Workspace = (typeof WORKSPACES)[number]

const byToken = new Map<string, Workspace>(WORKSPACES.map((w) => [w.token, w]))

declare module 'fastify' {
  interface FastifyRequest {
    workspace: Workspace
  }
}

export async function requireWorkspace(request: FastifyRequest, reply: FastifyReply) {
  const header = request.headers.authorization ?? ''
  const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : ''
  const workspace = byToken.get(token)

  if (!workspace) {
    return reply.code(401).send({ error: { code: 'unauthorized', message: 'Provide a valid workspace token.' } })
  }

  request.workspace = workspace
}
