import cors from '@fastify/cors'
import Fastify from 'fastify'
import { loggerOptions } from './logger.js'
import { generationRoutes } from './routes/generations.js'

export async function buildApp() {
  const app = Fastify({ logger: loggerOptions })
  await app.register(cors, { origin: true })
  await app.register(generationRoutes)
  app.get('/health', async () => ({ ok: true }))
  return app
}
