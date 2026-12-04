import { buildApp } from './app.js'
import { env } from './env.js'
import { startWorker } from './jobs/generate.worker.js'
import { stopBoss } from './jobs/boss.js'

const app = await buildApp()
await startWorker()
await app.listen({ port: env.PORT, host: '0.0.0.0' })

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close()
    await stopBoss()
    process.exit(0)
  })
}
