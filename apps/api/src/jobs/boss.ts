import { PgBoss } from 'pg-boss'
import { env } from '../env.js'

export const GENERATE_QUEUE = 'generate-video'

let instance: PgBoss | null = null

/**
 * One pg-boss instance per process. It stores its jobs in the same Postgres
 * database as the application, which is what lets us enqueue a job inside the
 * transaction that creates the request row (see repo/generations.ts).
 */
export async function getBoss(): Promise<PgBoss> {
  if (instance) return instance

  const boss = new PgBoss({
    connectionString: env.DATABASE_URL,
    useListenNotify: true,
  })
  boss.on('error', (error) => console.error('pg-boss error', error))
  await boss.start()
  await boss.createQueue(GENERATE_QUEUE, { notify: true })
  instance = boss
  return boss
}

export async function stopBoss() {
  if (!instance) return
  await instance.stop({ graceful: true })
  instance = null
}
