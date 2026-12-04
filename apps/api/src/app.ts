import cors from '@fastify/cors'
import Fastify from 'fastify'
import { loggerOptions } from './logger.js'
import { generationRoutes } from './routes/generations.js'

type AppOptions = {
  logStream?: NodeJS.WritableStream
  logLevel?: string
}

export async function buildApp(options: AppOptions = {}) {
  const logger = options.logStream
    ? { ...loggerOptions, level: options.logLevel ?? loggerOptions.level, stream: options.logStream }
    : loggerOptions
  const app = Fastify({ logger })
  await app.register(cors, { origin: true })
  await app.register(generationRoutes)
  app.get('/health', async () => ({ ok: true }))
  return app
}
