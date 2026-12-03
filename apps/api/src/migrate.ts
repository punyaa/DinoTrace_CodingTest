import { readdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pool } from './db/client.js'

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations')

async function main() {
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort()
  for (const file of files) {
    const sql = await readFile(join(migrationsDir, file), 'utf8')
    await pool.query(sql)
    console.log(`applied ${file}`)
  }
  await pool.end()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
